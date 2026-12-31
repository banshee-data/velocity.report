// MetalRenderer.swift
// Main Metal renderer for point clouds, boxes, and trails.
//
// This renderer uses Metal for efficient GPU-accelerated rendering of:
// - Point clouds as point sprites
// - Bounding boxes as instanced geometry
// - Track trails as polylines
// - 2D overlays for debug visualisation
//
// M7: Uses pre-allocated buffer reuse to reduce allocation pressure
// at 10-20 fps with 70k points per frame.

import MetalKit
import QuartzCore
import simd

/// Main renderer that coordinates all Metal drawing.
class MetalRenderer: NSObject, MTKViewDelegate {

    // MARK: - Metal Resources

    let device: MTLDevice
    let commandQueue: MTLCommandQueue

    // Render pipelines
    var pointCloudPipeline: MTLRenderPipelineState?
    var boxPipeline: MTLRenderPipelineState?
    var trailPipeline: MTLRenderPipelineState?
    var linePipeline: MTLRenderPipelineState?  // M6: Debug overlay lines
    /// The city tiles' triangles (flat shaded) and street lines.
    private(set) var cityTrianglePipeline: MTLRenderPipelineState?
    private(set) var cityLinePipeline: MTLRenderPipelineState?

    // Depth stencil
    var depthStencilState: MTLDepthStencilState?

    // MARK: - Uniforms

    struct Uniforms {
        var modelViewProjection: simd_float4x4
        var modelView: simd_float4x4
        var pointSize: Float
        var time: Float
        /// x is the point colouring mode (see IntensityColouring); y unused.
        var padding: simd_float2
    }

    /// How points of classes 0 to 2 take their colour. The shader reads it
    /// from `Uniforms.padding.x`.
    enum IntensityColouring: Float {
        /// Class colour brightened by intensity: the live view's default.
        case modulated = 0
        /// Class colour alone, with no intensity in it at all.
        case flat = 1
        /// Colour looked up from `intensityTable` by the raw code.
        case table = 2
    }

    var intensityColouring: IntensityColouring = .modulated
    /// 256 colours, one per raw intensity code. Always bound, because the
    /// fragment function declares it whatever the mode.
    var intensityTable: [SIMD4<Float>] = Array(repeating: SIMD4(1, 1, 1, 1), count: 256) {
        didSet { if intensityTable != oldValue { intensityTableBuffer = nil } }
    }
    private var intensityTableBuffer: MTLBuffer?

    var uniforms = Uniforms(
        modelViewProjection: matrix_identity_float4x4, modelView: matrix_identity_float4x4,
        pointSize: 5.0, time: 0, padding: simd_float2(0, 0))

    // MARK: - Camera

    var camera = Camera()
    /// The local frame the camera and every placed drawable are drawn in:
    /// camera-relative rendering (RenderOrigin.swift).
    private(set) var origin = RenderOrigin()
    /// Whether the origin follows the camera. Off in a site's sensor frame,
    /// which draws as it always has; on in city mode.
    var recentresOrigin = false

    // MARK: - City tiles

    /// Gerardus's city tiles, drawn by screen-space error.
    private(set) lazy var cityTiles: CityTileLayer = {
        let layer = CityTileLayer(device: device)
        layer.onTileLoaded = { [weak self] in self?.view?.needsDisplay = true }
        return layer
    }()
    var showCityTiles = true
    /// Whether the tiles can be drawn now: a tileset, and a frame they can be
    /// placed in (a placed site's, or the city's own).
    private(set) var cityTilesPlaced = false
    /// Within this disc of the sensor, in the city frame, the city's
    /// buildings fade in the site's own view so the site's measured
    /// buildings are not drawn twice: centre, then inner and outer radii.
    /// Applied only through `cityBuildingFade`.
    var cityFade: (centre: SIMD3<Double>, inner: Float, outer: Float)?

    /// Where the stream's sensor frame sits in the world frame: identity in
    /// the sensor's own frame, the site's sensor-to-city in city mode.
    var streamWorldFromSensor = matrix_identity_double4x4 { didSet { view?.needsDisplay = true } }
    /// In city mode, the stream is drawn only inside its site's coverage,
    /// its boxes fading at the edge and coloured by class.
    var streamCoverage: SiteCoverage? {
        didSet { if streamCoverage != oldValue { coverageRing = nil } }
    }
    private var coverageRing: MTLBuffer?
    private var coverageRingCount = 0

    /// The stream's model matrix in the local frame.
    var streamModel: simd_float4x4 { origin.model(streamWorldFromSensor) }

    /// Draws the coverage ring of the site playing, on its ground.
    private func drawCoverageRing(encoder: MTLRenderCommandEncoder) {
        guard let coverage = streamCoverage, let pipeline = linePipeline else { return }
        if coverageRing == nil {
            let ring = coverage.ring(groundZ: SiteCoverage.groundZ)
            coverageRing = device.makeBuffer(
                bytes: ring, length: ring.count * 4, options: .storageModeShared)
            coverageRingCount = ring.count / 7
        }
        guard let ring = coverageRing else { return }
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBuffer(ring, offset: 0, index: 0)
        encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
        encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: coverageRingCount)
    }

    // MARK: - Nearby sites (Item 8)

    /// One nearby site's boxes, heading lines and coverage ring, drawn by
    /// its own sensor-to-city. Nothing in one is from another site.
    struct NearbyDrawable {
        let siteID: String
        let worldFromSensor: simd_double4x4
        let boxIDs: [String]
        let boxes: MTLBuffer?
        let boxCount: Int
        let lines: MTLBuffer?
        let lineVertexCount: Int
    }
    private(set) var nearby: [NearbyDrawable] = []

    /// Box instances for the city view: class colour, faded to the
    /// coverage edge, none beyond it. 16 floats of transform, 4 of colour.
    static func cityBoxInstances(_ boxes: [SceneBox], coverage: SiteCoverage) -> [Float] {
        var out = [Float]()
        for b in boxes {
            let distance = simd_length(SIMD2(b.x, b.y))
            let alpha = coverage.opacity(atDistance: distance)
            guard alpha > 0 else { continue }
            let transform =
                simd_float4x4(translation: SIMD3(b.x, b.y, b.z))
                * simd_float4x4(rotationZ: b.boxHeading)
                * simd_float4x4(
                    diagonal: SIMD4(max(b.length, 0.1), max(b.width, 0.1), max(b.height, 0.1), 1))
            for col in 0..<4 { for row in 0..<4 { out.append(transform[col][row]) } }
            let c = ClassColour.colour(for: b.classLabel)
            out += [c.x, c.y, c.z, alpha]
        }
        return out
    }

    /// A heading line per moving box, from its centre forward, plus the
    /// site's coverage ring: line vertices of x, y, z, r, g, b, a.
    static func cityHeadingLines(_ boxes: [SceneBox], coverage: SiteCoverage) -> [Float] {
        var out = [Float]()
        for b in boxes where b.speed > 0.5 {
            let alpha = coverage.opacity(atDistance: simd_length(SIMD2(b.x, b.y)))
            guard alpha > 0 else { continue }
            let c = ClassColour.colour(for: b.classLabel)
            let reach = b.length / 2 + 1.5
            out += [b.x, b.y, b.z, c.x, c.y, c.z, alpha]
            out += [
                b.x + cos(b.heading) * reach, b.y + sin(b.heading) * reach, b.z, c.x, c.y, c.z,
                alpha,
            ]
        }
        return out + coverage.ring(groundZ: SiteCoverage.groundZ)
    }

    /// Replaces the nearby sites drawn.
    func setNearbySites(_ frames: [NearbySiteFrame]) {
        func buffer(_ floats: [Float]) -> MTLBuffer? {
            floats.isEmpty
                ? nil
                : device.makeBuffer(
                    bytes: floats, length: floats.count * 4, options: .storageModeShared)
        }
        nearby = frames.map { frame in
            let instances = Self.cityBoxInstances(frame.boxes, coverage: .standard)
            let lines = Self.cityHeadingLines(frame.boxes, coverage: .standard)
            return NearbyDrawable(
                siteID: frame.siteID, worldFromSensor: frame.worldFromSensor,
                boxIDs: frame.boxes.map(\.id), boxes: buffer(instances),
                boxCount: instances.count / 20, lines: buffer(lines),
                lineVertexCount: lines.count / 7)
        }
        view?.needsDisplay = true
    }

    private func drawNearbySites(encoder: MTLRenderCommandEncoder) {
        guard isCityMode, !nearby.isEmpty, let boxPipeline, let linePipeline,
            let boxVerts = boxVertices
        else { return }
        for site in nearby {
            var u = Self.uniforms(
                Uniforms(
                    modelViewProjection: camera.projectionMatrix * camera.viewMatrix,
                    modelView: camera.viewMatrix, pointSize: pointSize, time: uniforms.time,
                    padding: .zero), model: origin.model(site.worldFromSensor))
            if let boxes = site.boxes, site.boxCount > 0 {
                encoder.setRenderPipelineState(boxPipeline)
                encoder.setVertexBuffer(boxVerts, offset: 0, index: 0)
                encoder.setVertexBuffer(boxes, offset: 0, index: 1)
                encoder.setVertexBytes(&u, length: MemoryLayout<Uniforms>.stride, index: 2)
                encoder.drawPrimitives(
                    type: .line, vertexStart: 0, vertexCount: boxVertexCount,
                    instanceCount: site.boxCount)
            }
            if let lines = site.lines, site.lineVertexCount > 0 {
                encoder.setRenderPipelineState(linePipeline)
                encoder.setVertexBuffer(lines, offset: 0, index: 0)
                encoder.setVertexBytes(&u, length: MemoryLayout<Uniforms>.stride, index: 1)
                encoder.drawPrimitives(
                    type: .line, vertexStart: 0, vertexCount: site.lineVertexCount)
            }
        }
    }

    /// Places the city tiles in the renderer's world frame; nil hides them.
    func placeCityTiles(worldFromCity: simd_double4x4?) {
        cityTilesPlaced = worldFromCity != nil
        cityTiles.worldFromCity = worldFromCity ?? matrix_identity_double4x4
        view?.needsDisplay = true
    }

    /// Moves the local frame so `world` is its origin, keeping the camera
    /// where it is in the world.
    func setOrigin(anchor world: SIMD3<Double>) {
        let shift = SIMD3<Float>(world - origin.anchor)
        origin.anchor = world
        camera.position -= shift
        camera.target -= shift
        if var saved = savedCamera {
            saved.position -= shift
            saved.target -= shift
            savedCamera = saved
        }
    }

    /// Recentres the local frame on the camera's target when it has strayed.
    func recentreOriginIfNeeded() {
        guard recentresOrigin, let shift = origin.recentre(target: camera.target) else { return }
        camera.position -= shift
        camera.target -= shift
        if var saved = savedCamera {
            saved.position -= shift
            saved.target -= shift
            savedCamera = saved
        }
    }

    /// The tile view for the current camera, in the city frame.
    func cityTileView(viewportHeight: Double) -> TileView {
        let cityFromWorld = cityTiles.worldFromCity.inverse
        let eyeWorld = origin.world(camera.position)
        let eye4 = cityFromWorld * SIMD4(eyeWorld, 1)
        let clip =
            simd_double4x4(camera.projectionMatrix * camera.viewMatrix)
            * simd_double4x4(origin.model(cityTiles.worldFromCity))
        let frustum = Frustum(clip: clip)
        return TileView(
            eye: SIMD3(eye4.x, eye4.y, eye4.z), viewportHeight: max(viewportHeight, 1),
            fovY: Double(camera.fov) * .pi / 180, maximumError: cityTiles.maximumError,
            inFrustum: { centre, radius in frustum.contains(sphere: centre, radius: radius) })
    }

    private func drawCityTiles(encoder: MTLRenderCommandEncoder, viewportHeight: Double) {
        guard showCityTiles, cityTilesPlaced, cityTiles.tileset != nil,
            let triangles = cityTrianglePipeline, let lines = cityLinePipeline
        else { return }
        let selection = cityTiles.select(view: cityTileView(viewportHeight: viewportHeight))
        let fadeNow = cityBuildingFade
        let fade = fadeNow.map { SIMD4<Float>(0, 0, $0.inner, $0.outer) }
        cityTiles.draw(
            encoder: encoder, triangles: triangles, lines: lines, origin: origin,
            view: camera.viewMatrix, projection: camera.projectionMatrix, selection: selection,
            fade: fade, fadeCity: fadeNow?.centre)
        encoder.setDepthStencilState(depthStencilState)
    }

    // Camera control state
    private var isDragging = false
    private var lastMouseLocation = CGPoint.zero
    private var cameraModifier: CameraModifier = .orbit

    enum CameraModifier {
        case orbit  // Rotate around target
        case pan  // Move parallel to view
    }

    // MARK: - Frame Data

    // M3.5: Composite renderer for split streaming
    var compositeRenderer: CompositePointCloudRenderer?

    // Legacy point buffer (for backwards compatibility)
    var pointBuffer: MTLBuffer?
    var pointCount: Int = 0
    // M7: Buffer capacity tracking for pre-allocation reuse
    private var pointBufferCapacity: Int = 0

    var boxVertices: MTLBuffer?
    var boxVertexCount: Int = 0
    var boxInstances: MTLBuffer?
    var boxInstanceCount: Int = 0

    /// Boxes a caller other than the tracker draws: the annotation window's
    /// physical references. Their own buffer, so that a frame of tracks does
    /// not replace them and `showBoxes`, which is about tracks, does not hide
    /// them.
    private(set) var overlayBoxes: [OverlayBox] = []
    private var overlayBoxInstances: MTLBuffer?

    private var comparisonPrimary: ComparisonSourceFrame?
    private var comparisonMatched: ComparisonSourceFrame?
    private var comparisonReplacesPrimary = false
    var comparisonDiffIsCurrent: Bool {
        comparisonReplacesPrimary && comparisonMatched != nil
            && comparisonPrimary == comparisonMatched
    }
    private var comparisonBoxes: MTLBuffer?
    private var comparisonTrail: MTLBuffer?
    private var comparisonDelta: MTLBuffer?
    private var comparisonBoxVertexCount = 0
    private var comparisonTrailVertexCount = 0
    private var comparisonDeltaVertexCount = 0

    // M4: Cluster rendering
    var clusterInstances: MTLBuffer?
    var clusterInstanceCount: Int = 0

    var trailVertices: MTLBuffer?
    var trailVertexCount: Int = 0
    var trailSegments: [(start: Int, count: Int)] = []  // Ranges of disconnected line-pair vertices

    // M5: Heading arrow vertices (rendered as lines showing OBB heading direction)
    var headingArrowVertices: MTLBuffer?
    var headingArrowVertexCount: Int = 0

    /// Reference geometry from the Gerardus alignment service, in the site
    /// frame. `referenceModelMatrix` (the inverse of the sensor's pose) draws
    /// it in the sensor frame, so moving the pose replaces one matrix and no
    /// buffer. Not transient: clearing a replay's data leaves it in place.
    private var referenceAerialBuffer: MTLBuffer?
    private(set) var referenceAerialCount: Int = 0
    /// Registered scans: points like the aerial ones, with a toggle of their
    /// own, coloured by scan from the same palette.
    private var referenceScanBuffer: MTLBuffer?
    private(set) var referenceScanCount: Int = 0
    private var referenceFootprintBuffer: MTLBuffer?
    private(set) var referenceFootprintVertexCount: Int = 0
    /// DataSF boxes' walls and the observed layer's wall planes: lines, each
    /// with a toggle of its own.
    private var referenceBoxBuffer: MTLBuffer?
    private(set) var referenceBoxVertexCount: Int = 0
    private var referenceWallPlaneBuffer: MTLBuffer?
    private(set) var referenceWallPlaneVertexCount: Int = 0
    private var referenceObservedBuffer: MTLBuffer?
    private(set) var referenceObservedVertexCount: Int = 0
    private var referenceGroundMeshBuffer: MTLBuffer?
    private(set) var referenceGroundMeshVertexCount: Int = 0
    /// The street layers: kerbs and islands, and the City's centrelines
    /// with their intersections.
    private var referenceKerbBuffer: MTLBuffer?
    private(set) var referenceKerbVertexCount: Int = 0
    private var referenceCityStreetBuffer: MTLBuffer?
    private(set) var referenceCityStreetVertexCount: Int = 0
    /// The W4–W7 layers: building parts and roof outlines as lines, roof
    /// fills as translucent triangles, lane markings, poles and signs, trees.
    private var referenceBuildingBuffer: MTLBuffer?
    private(set) var referenceBuildingVertexCount: Int = 0
    private var referenceRoofFillBuffer: MTLBuffer?
    private(set) var referenceRoofFillVertexCount: Int = 0
    private var referenceLaneMarkingBuffer: MTLBuffer?
    private(set) var referenceLaneMarkingVertexCount: Int = 0
    private var referenceStreetFurnitureBuffer: MTLBuffer?
    private(set) var referenceStreetFurnitureVertexCount: Int = 0
    private var referenceTreeBuffer: MTLBuffer?
    private(set) var referenceTreeVertexCount: Int = 0
    private var referencePaletteBuffer: MTLBuffer?
    /// The road surface preview (Gerardus layer 17), in the site frame like
    /// the rest of the reference, so it draws through the same model matrix.
    /// Fill is triangles; the rest are lines. See RoadSurfaceStyle.
    private var roadFillBuffer: MTLBuffer?
    private var roadWireBuffer: MTLBuffer?
    private var roadCentreBuffer: MTLBuffer?
    private var roadBoundaryBuffer: MTLBuffer?
    private var roadGapBuffer: MTLBuffer?
    private var roadSelectionBuffer: MTLBuffer?
    private(set) var roadCounts = RoadOverlayCounts()
    /// Draw calls the road overlay made in the last frame, for the traverse
    /// measurement.
    private(set) var roadDrawCalls = 0
    /// Called after each frame with its interval since the last, the CPU time
    /// spent encoding it, and its GPU time (from the command buffer): set
    /// while a traverse is measured, nil otherwise.
    var frameTimingSink:
        (@Sendable (_ interval: Double, _ encodeMs: Double, _ gpuMs: Double) -> Void)?
    private var lastFrameStart: CFTimeInterval?
    /// Called at the start of each draw, on the main thread, while continuous
    /// drawing is on: the driving view's clock.
    private var frameTick: (() -> Void)?
    /// A one-shot capture of the next frame's colour, for review screenshots.
    private var pendingCapture: ((CGImage?) -> Void)?
    private(set) var followingReviewOverlay = FollowingReviewOverlay()
    private var followingReviewBuffer: MTLBuffer?
    private var followingReviewVertexCount = 0

    func setFollowingReviewOverlay(_ overlay: FollowingReviewOverlay) {
        let rolesChanged =
            followingReviewOverlay.followerID != overlay.followerID
            || followingReviewOverlay.leaderID != overlay.leaderID
            || followingReviewOverlay.candidateIDs != overlay.candidateIDs
        let verticesChanged = followingReviewOverlay.vertices != overlay.vertices
        followingReviewOverlay = overlay
        if verticesChanged {
            followingReviewBuffer =
                overlay.vertices.isEmpty
                ? nil
                : device.makeBuffer(
                    bytes: overlay.vertices,
                    length: overlay.vertices.count * MemoryLayout<Float>.stride,
                    options: .storageModeShared)
            followingReviewVertexCount =
                followingReviewBuffer == nil ? 0 : overlay.vertices.count / 7
        }
        if rolesChanged, let tracks = _lastTracks { updateBoxInstances(TrackSet(tracks: tracks)) }
        if rolesChanged || verticesChanged { view?.needsDisplay = true }
    }

    private func followingColour(_ id: String, alpha: Float) -> SIMD4<Float>? {
        guard followingReviewOverlay.followerID != nil else { return nil }
        if id == followingReviewOverlay.followerID { return SIMD4(0.15, 0.85, 0.95, alpha) }
        if id == followingReviewOverlay.leaderID { return SIMD4(0.72, 0.45, 1, alpha) }
        if followingReviewOverlay.candidateIDs.contains(id) {
            return SIMD4(0.9, 0.65, 0.2, alpha * 0.6)
        }
        return SIMD4(0.5, 0.5, 0.5, alpha * 0.25)
    }

    private func drawFollowingReview(encoder: MTLRenderCommandEncoder) {
        guard let pipeline = linePipeline, let buffer = followingReviewBuffer,
            followingReviewVertexCount >= 2
        else { return }
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBuffer(buffer, offset: 0, index: 0)
        encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
        encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: followingReviewVertexCount)
    }
    private(set) var referenceModelMatrix: simd_float4x4 = matrix_identity_float4x4
    private(set) var roadModelMatrix: simd_float4x4 = matrix_identity_float4x4
    private(set) var referenceVisibility = ReferenceVisibility()
    /// Aerial points are dense; drawn at full size they bury the scan.
    static let referencePointScale: Float = 0.5
    /// The uploaded scan coloured by EvaluatePose's residuals, in the sensor
    /// frame. Drawn over the background points it repeats, so its depth
    /// test lets equal depths through.
    private var residualBuffer: MTLBuffer?
    private(set) var residualPointCount: Int = 0
    private var residualPaletteBuffer: MTLBuffer?
    private var residualDepthState: MTLDepthStencilState?
    /// The street painter's marks, draft and handles, in the site frame:
    /// triangles for fills and bands, and lines. Drawn through the
    /// reference's model matrix, over everything while the plan view is
    /// locked, depth-tested like the reference otherwise.
    private var streetFillBuffer: MTLBuffer?
    private(set) var streetFillVertexCount: Int = 0
    private var streetLineBuffer: MTLBuffer?
    private(set) var streetLineVertexCount: Int = 0
    private var overlayDepthState: MTLDepthStencilState?
    /// The camera a holder replaced, while one holds the camera; nil
    /// otherwise. The street painter's plan view, the camera pane's orbit
    /// and its free flight each take the camera this way, one at a time,
    /// and the camera it replaced is put back, or kept, when it lets go.
    private(set) var savedCamera: Camera?
    private(set) var cameraHolder: CameraHolder?
    /// While the plan view holds the camera, orbiting is refused: it looks
    /// straight down and only pans and zooms.
    var isPlanLocked: Bool { cameraHolder == .plan }
    /// The camera pane's orbit preview: a closed line strip round the
    /// ellipse and a tick at its start, in the frame the camera is in.
    private var cameraPathBuffer: MTLBuffer?
    private(set) var cameraPathVertexCount: Int = 0
    private var cameraPathStripCount: Int = 0

    // M6: Debug overlay buffers
    var debugLineVertices: MTLBuffer?  // Association lines + residual vectors
    var debugLineVertexCount: Int = 0
    var ellipseVertices: MTLBuffer?  // Gating ellipses
    var ellipseVertexCount: Int = 0
    var ellipseSegments: [(start: Int, count: Int)] = []  // Each ellipse's range

    // MARK: - Settings

    var showPoints: Bool = true
    var showBackground: Bool = true  // Background grid points toggle
    var showBoxes: Bool = true
    var showClusters: Bool = true  // M4: Toggle for cluster rendering
    var showVelocity: Bool = true  // Toggle for heading/velocity arrows on tracks
    var showTrails: Bool = true
    var showDebug: Bool = false  // M6: Master debug overlay toggle
    var showGating: Bool = false  // M6: Gating ellipses
    var showAssociation: Bool = false  // M6: Association lines
    var showResiduals: Bool = false  // M6: Residual vectors
    var showGrid: Bool = true  // Ground reference grid
    var showHeadingSource: Bool = false  // Debug: colour boxes by heading source instead of state
    var pointSize: Float = 5.0
    var backgroundColor: MTLClearColor = MTLClearColor(red: 0.1, green: 0.1, blue: 0.15, alpha: 1.0)

    // Ground grid buffer (generated once)
    var gridVertices: MTLBuffer?
    var gridVertexCount: Int = 0

    // M7: Track selection
    var selectedTrackID: String? {
        didSet { if selectedTrackID != oldValue { refreshTrackSelection() } }
    }
    private var identityPin: String?
    private var selectableTrails: TrackSet?

    func setIdentityPin(_ id: String?) {
        guard identityPin != id else { return }
        identityPin = id
        refreshTrackSelection()
    }

    private func refreshTrackSelection() {
        if let tracks = _lastTracks { updateBoxInstances(TrackSet(tracks: tracks)) }
        view?.needsDisplay = true
    }

    // Track filtering: tracks in this set are hidden from rendering
    var hiddenTrackIDs: Set<String> = []

    // When true, foreground points not inside any visible track bounding box are hidden
    var filterOnlyInBox: Bool = false

    // Weak reference to the MTKView for on-demand redraw requests
    weak var view: MTKView?

    // Monotonic start time for framerate-independent time tracking
    private let startTime: CFTimeInterval = CACurrentMediaTime()

    // MARK: - Initialisation

    init?(metalView: MTKView) {
        guard let device = MTLCreateSystemDefaultDevice() else {
            NSLog("[MetalRenderer] Metal is not supported on this device")
            return nil
        }

        self.device = device

        guard let commandQueue = device.makeCommandQueue() else {
            NSLog("[MetalRenderer] Failed to create command queue")
            return nil
        }
        self.commandQueue = commandQueue

        super.init()

        self.view = metalView
        metalView.device = device
        metalView.delegate = self
        metalView.colorPixelFormat = .bgra8Unorm
        metalView.depthStencilPixelFormat = .depth32Float
        metalView.clearDepth = Camera.clearDepth
        metalView.clearColor = backgroundColor

        // Build pipelines
        buildPipelines(metalView: metalView)
        buildDepthStencil()
        buildBoxGeometry()

        // M3.5: Initialise composite renderer
        compositeRenderer = CompositePointCloudRenderer(device: device)

        // Generate ground reference grid
        buildGridGeometry()
    }

    // MARK: - Ground Grid

    /// Generates a ground-plane reference grid on z=0 spanning ±gridExtent metres
    /// with lines every gridStep metres.  Uses the debugLineVertex format (7 floats
    /// per vertex: x, y, z, r, g, b, a).
    private func buildGridGeometry() {
        let gridExtent: Float = 50  // ±50 m
        let gridStep: Float = 5  // line every 5 m
        let majorStep: Float = 10  // every 10 m slightly brighter

        var verts: [Float] = []

        // Grid lines parallel to X axis (varying Y)
        var y: Float = -gridExtent
        while y <= gridExtent {
            let isMajor = abs(y.remainder(dividingBy: majorStep)) < 0.01
            let alpha: Float = isMajor ? 0.25 : 0.12
            let grey: Float = isMajor ? 0.5 : 0.35
            // Start vertex
            verts.append(contentsOf: [-gridExtent, y, 0, grey, grey, grey, alpha])
            // End vertex
            verts.append(contentsOf: [gridExtent, y, 0, grey, grey, grey, alpha])
            y += gridStep
        }

        // Grid lines parallel to Y axis (varying X)
        var x: Float = -gridExtent
        while x <= gridExtent {
            let isMajor = abs(x.remainder(dividingBy: majorStep)) < 0.01
            let alpha: Float = isMajor ? 0.25 : 0.12
            let grey: Float = isMajor ? 0.5 : 0.35
            verts.append(contentsOf: [x, -gridExtent, 0, grey, grey, grey, alpha])
            verts.append(contentsOf: [x, gridExtent, 0, grey, grey, grey, alpha])
            x += gridStep
        }

        // Origin axes (slightly coloured)
        // X axis (red)
        verts.append(contentsOf: [-gridExtent, 0, 0, 0.6, 0.2, 0.2, 0.4])
        verts.append(contentsOf: [gridExtent, 0, 0, 0.6, 0.2, 0.2, 0.4])
        // Y axis (green)
        verts.append(contentsOf: [0, -gridExtent, 0, 0.2, 0.6, 0.2, 0.4])
        verts.append(contentsOf: [0, gridExtent, 0, 0.2, 0.6, 0.2, 0.4])

        gridVertexCount = verts.count / 7
        let bufferSize = verts.count * MemoryLayout<Float>.stride
        gridVertices = device.makeBuffer(
            bytes: verts, length: bufferSize, options: .storageModeShared)
    }

    // MARK: - Pipeline Setup

    private func buildPipelines(metalView: MTKView) {
        guard let library = device.makeDefaultLibrary() else {
            print("Failed to create shader library")
            return
        }

        // Point cloud pipeline
        if let vertexFunc = library.makeFunction(name: "pointVertex"),
            let fragmentFunc = library.makeFunction(name: "pointFragment")
        {

            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertexFunc
            descriptor.fragmentFunction = fragmentFunc
            descriptor.colorAttachments[0].pixelFormat = metalView.colorPixelFormat
            descriptor.depthAttachmentPixelFormat = metalView.depthStencilPixelFormat

            // Enable blending for point sprites
            descriptor.colorAttachments[0].isBlendingEnabled = true
            descriptor.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
            descriptor.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha

            do {
                pointCloudPipeline = try device.makeRenderPipelineState(descriptor: descriptor)
            } catch { print("Failed to create point cloud pipeline: \(error)") }
        }

        // Box pipeline
        if let vertexFunc = library.makeFunction(name: "boxVertex"),
            let fragmentFunc = library.makeFunction(name: "boxFragment")
        {

            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertexFunc
            descriptor.fragmentFunction = fragmentFunc
            descriptor.colorAttachments[0].pixelFormat = metalView.colorPixelFormat
            descriptor.depthAttachmentPixelFormat = metalView.depthStencilPixelFormat

            do { boxPipeline = try device.makeRenderPipelineState(descriptor: descriptor) } catch {
                print("Failed to create box pipeline: \(error)")
            }
        }

        // Trail pipeline
        if let vertexFunc = library.makeFunction(name: "trailVertex"),
            let fragmentFunc = library.makeFunction(name: "trailFragment")
        {

            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertexFunc
            descriptor.fragmentFunction = fragmentFunc
            descriptor.colorAttachments[0].pixelFormat = metalView.colorPixelFormat
            descriptor.depthAttachmentPixelFormat = metalView.depthStencilPixelFormat

            // Enable blending for trail fade
            descriptor.colorAttachments[0].isBlendingEnabled = true
            descriptor.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
            descriptor.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha

            do { trailPipeline = try device.makeRenderPipelineState(descriptor: descriptor) } catch
            { print("Failed to create trail pipeline: \(error)") }
        }

        // City tiles: one pipeline for triangles and lines, blended so the
        // fade near a played site shows what is behind it.
        if let vertexFunc = library.makeFunction(name: "cityTileVertex"),
            let fragmentFunc = library.makeFunction(name: "cityTileFragment")
        {
            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertexFunc
            descriptor.fragmentFunction = fragmentFunc
            descriptor.colorAttachments[0].pixelFormat = metalView.colorPixelFormat
            descriptor.depthAttachmentPixelFormat = metalView.depthStencilPixelFormat
            descriptor.colorAttachments[0].isBlendingEnabled = true
            descriptor.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
            descriptor.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha
            do {
                cityTrianglePipeline = try device.makeRenderPipelineState(descriptor: descriptor)
                cityLinePipeline = cityTrianglePipeline
            } catch { print("Failed to create city tile pipeline: \(error)") }
        }

        // M6: Debug line pipeline (uses debugLine shaders for coloured lines)
        if let vertexFunc = library.makeFunction(name: "debugLineVertex"),
            let fragmentFunc = library.makeFunction(name: "debugLineFragment")
        {

            let descriptor = MTLRenderPipelineDescriptor()
            descriptor.vertexFunction = vertexFunc
            descriptor.fragmentFunction = fragmentFunc
            descriptor.colorAttachments[0].pixelFormat = metalView.colorPixelFormat
            descriptor.depthAttachmentPixelFormat = metalView.depthStencilPixelFormat

            // Enable blending for debug overlays
            descriptor.colorAttachments[0].isBlendingEnabled = true
            descriptor.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
            descriptor.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha

            do { linePipeline = try device.makeRenderPipelineState(descriptor: descriptor) } catch {
                print("Failed to create debug line pipeline: \(error)")
            }
        }
    }

    private func buildDepthStencil() {
        let descriptor = MTLDepthStencilDescriptor()
        // Reversed depth (Camera.ndcNear is 1): nearer is greater.
        descriptor.depthCompareFunction = .greater
        descriptor.isDepthWriteEnabled = true
        depthStencilState = device.makeDepthStencilState(descriptor: descriptor)
        descriptor.depthCompareFunction = .greaterEqual
        residualDepthState = device.makeDepthStencilState(descriptor: descriptor)
        descriptor.depthCompareFunction = .always
        descriptor.isDepthWriteEnabled = false
        overlayDepthState = device.makeDepthStencilState(descriptor: descriptor)
    }

    private func buildBoxGeometry() {
        // Unit cube wireframe vertices (centered at origin, size 1x1x1)
        // Will be scaled/rotated/translated by instance transforms
        let vertices: [Float] = [
            // Bottom face edges
            -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, -0.5,
            0.5, 0, -0.5, -0.5, 0,
            // Top face edges
            -0.5, -0.5, 1, 0.5, -0.5, 1, 0.5, -0.5, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, -0.5, 0.5, 1, -0.5,
            0.5, 1, -0.5, -0.5, 1,
            // Vertical edges
            -0.5, -0.5, 0, -0.5, -0.5, 1, 0.5, -0.5, 0, 0.5, -0.5, 1, 0.5, 0.5, 0, 0.5, 0.5, 1,
            -0.5, 0.5, 0, -0.5, 0.5, 1,
        ]

        let bufferSize = vertices.count * MemoryLayout<Float>.stride
        boxVertices = device.makeBuffer(
            bytes: vertices, length: bufferSize, options: .storageModeShared)
        boxVertexCount = vertices.count / 3  // Each vertex is 3 floats (x, y, z)
    }

    /// A wireframe box over the scene, standing on its base.
    struct OverlayBox: Equatable {
        /// The centre of the box's base.
        var base: simd_float3
        var yawRad: Float
        var length: Float
        var width: Float
        var height: Float
        var colour: simd_float4
    }

    /// Replaces the overlay boxes. Nothing is uploaded when they have not
    /// changed, so a caller can set them on every update.
    func setOverlayBoxes(_ boxes: [OverlayBox]) {
        guard boxes != overlayBoxes else { return }
        overlayBoxes = boxes
        var instances = [Float]()
        instances.reserveCapacity(boxes.count * 20)
        for box in boxes {
            let scale = simd_float4x4(
                diagonal: simd_float4(
                    max(box.length, 0.01), max(box.width, 0.01), max(box.height, 0.01), 1))
            let transform =
                simd_float4x4(translation: box.base) * simd_float4x4(rotationZ: box.yawRad) * scale
            for col in 0..<4 { for row in 0..<4 { instances.append(transform[col][row]) } }
            instances.append(contentsOf: [box.colour.x, box.colour.y, box.colour.z, box.colour.w])
        }
        overlayBoxInstances =
            instances.isEmpty
            ? nil
            : device.makeBuffer(
                bytes: instances, length: instances.count * MemoryLayout<Float>.stride,
                options: .storageModeShared)
        view?.needsDisplay = true
    }

    // MARK: - Reference Overlay

    /// Replaces the reference geometry, or removes it with nil.
    func setReferenceOverlay(_ vertices: ReferenceOverlayVertices?) {
        func buffer(_ floats: [Float]) -> MTLBuffer? {
            floats.isEmpty
                ? nil
                : device.makeBuffer(
                    bytes: floats, length: floats.count * MemoryLayout<Float>.stride,
                    options: .storageModeShared)
        }
        referenceAerialBuffer = buffer(vertices?.aerial ?? [])
        referenceAerialCount = referenceAerialBuffer == nil ? 0 : vertices?.aerialCount ?? 0
        referenceScanBuffer = buffer(vertices?.scans ?? [])
        referenceScanCount = referenceScanBuffer == nil ? 0 : vertices?.scanCount ?? 0
        referenceFootprintBuffer = buffer(vertices?.footprintLines ?? [])
        referenceFootprintVertexCount =
            referenceFootprintBuffer == nil ? 0 : vertices?.footprintVertexCount ?? 0
        referenceBoxBuffer = buffer(vertices?.boxLines ?? [])
        referenceBoxVertexCount = referenceBoxBuffer == nil ? 0 : vertices?.boxVertexCount ?? 0
        referenceWallPlaneBuffer = buffer(vertices?.wallPlaneLines ?? [])
        referenceWallPlaneVertexCount =
            referenceWallPlaneBuffer == nil ? 0 : vertices?.wallPlaneVertexCount ?? 0
        referenceObservedBuffer = buffer(vertices?.observedLines ?? [])
        referenceObservedVertexCount =
            referenceObservedBuffer == nil ? 0 : vertices?.observedVertexCount ?? 0
        referenceGroundMeshBuffer = buffer(vertices?.groundMeshLines ?? [])
        referenceGroundMeshVertexCount =
            referenceGroundMeshBuffer == nil ? 0 : vertices?.groundMeshVertexCount ?? 0
        referenceKerbBuffer = buffer(vertices?.kerbLines ?? [])
        referenceKerbVertexCount = referenceKerbBuffer == nil ? 0 : vertices?.kerbVertexCount ?? 0
        referenceCityStreetBuffer = buffer(vertices?.cityStreetLines ?? [])
        referenceCityStreetVertexCount =
            referenceCityStreetBuffer == nil ? 0 : vertices?.cityStreetVertexCount ?? 0
        referenceBuildingBuffer = buffer(vertices?.buildingLines ?? [])
        referenceBuildingVertexCount =
            referenceBuildingBuffer == nil ? 0 : vertices?.buildingVertexCount ?? 0
        referenceRoofFillBuffer = buffer(vertices?.roofFills ?? [])
        referenceRoofFillVertexCount =
            referenceRoofFillBuffer == nil ? 0 : vertices?.roofFillVertexCount ?? 0
        referenceLaneMarkingBuffer = buffer(vertices?.laneMarkingLines ?? [])
        referenceLaneMarkingVertexCount =
            referenceLaneMarkingBuffer == nil ? 0 : vertices?.laneMarkingVertexCount ?? 0
        referenceStreetFurnitureBuffer = buffer(vertices?.streetFurnitureLines ?? [])
        referenceStreetFurnitureVertexCount =
            referenceStreetFurnitureBuffer == nil ? 0 : vertices?.streetFurnitureVertexCount ?? 0
        referenceTreeBuffer = buffer(vertices?.treeLines ?? [])
        referenceTreeVertexCount = referenceTreeBuffer == nil ? 0 : vertices?.treeVertexCount ?? 0
        referencePaletteBuffer = vertices.flatMap { vertices in
            vertices.palette.withUnsafeBytes { table in
                device.makeBuffer(bytes: table.baseAddress!, length: table.count, options: [])
            }
        }
        view?.needsDisplay = true
    }

    /// Replaces the road overlay, or removes it with nil. Whole buffers are
    /// swapped between frames; a frame in flight keeps the ones it holds.
    func setRoadOverlay(_ vertices: RoadOverlayVertices?) {
        func buffer(_ floats: [Float]) -> MTLBuffer? {
            floats.isEmpty
                ? nil
                : device.makeBuffer(
                    bytes: floats, length: floats.count * MemoryLayout<Float>.stride,
                    options: .storageModeShared)
        }
        let v = vertices ?? RoadOverlayVertices()
        roadFillBuffer = buffer(v.fill)
        roadWireBuffer = buffer(v.wire)
        roadCentreBuffer = buffer(v.centre)
        roadBoundaryBuffer = buffer(v.boundary)
        roadGapBuffer = buffer(v.gaps)
        roadSelectionBuffer = buffer(v.selection)
        // Counts only, not the arrays, are kept.
        roadCounts = RoadOverlayCounts(v)
        view?.needsDisplay = true
    }

    func setReferenceModelMatrix(_ matrix: simd_float4x4) {
        guard matrix != referenceModelMatrix else { return }
        referenceModelMatrix = matrix
        view?.needsDisplay = true
    }

    func setRoadModelMatrix(_ matrix: simd_float4x4) {
        guard matrix != roadModelMatrix else { return }
        roadModelMatrix = matrix
        view?.needsDisplay = true
    }

    var roadUniforms: Uniforms { Self.uniforms(uniforms, model: roadModelMatrix) }

    /// Replaces the residual-coloured scan, or removes it with nil.
    /// `vertices` use the point layout, with a palette code in the
    /// intensity slot.
    func setResidualOverlay(_ vertices: [Float]?, palette: [SIMD4<Float>]) {
        if let vertices, !vertices.isEmpty {
            residualBuffer = device.makeBuffer(
                bytes: vertices, length: vertices.count * MemoryLayout<Float>.stride,
                options: .storageModeShared)
            residualPointCount = residualBuffer == nil ? 0 : vertices.count / 5
            residualPaletteBuffer = palette.withUnsafeBytes { table in
                device.makeBuffer(bytes: table.baseAddress!, length: table.count, options: [])
            }
        } else {
            residualBuffer = nil
            residualPointCount = 0
        }
        view?.needsDisplay = true
    }

    func setReferenceVisibility(_ visibility: ReferenceVisibility) {
        guard visibility != referenceVisibility else { return }
        referenceVisibility = visibility
        view?.needsDisplay = true
    }

    // MARK: - Street painter

    /// Replaces the street painter's overlay, or removes it with nil.
    func setStreetOverlay(_ vertices: StreetOverlayVertices?) {
        func buffer(_ floats: [Float]) -> MTLBuffer? {
            floats.isEmpty
                ? nil
                : device.makeBuffer(
                    bytes: floats, length: floats.count * MemoryLayout<Float>.stride,
                    options: .storageModeShared)
        }
        streetFillBuffer = buffer(vertices?.fills ?? [])
        streetFillVertexCount = streetFillBuffer == nil ? 0 : vertices?.fillVertexCount ?? 0
        streetLineBuffer = buffer(vertices?.lines ?? [])
        streetLineVertexCount = streetLineBuffer == nil ? 0 : vertices?.lineVertexCount ?? 0
        view?.needsDisplay = true
    }

    /// Locks the camera to the street painter's plan view. The first call
    /// keeps the camera it replaces; the view's aspect stays the view's.
    /// Refused while the camera pane holds the camera.
    func setPlanCamera(_ next: Camera) { holdCamera(.plan, next) }

    /// Unlocks the camera and puts back the one the plan view replaced, at
    /// the view's aspect now.
    func exitPlanView() { releaseCamera(.plan, restore: true) }

    /// Moves the camera for `holder`. The first call keeps the camera it
    /// replaces; the view's aspect stays the view's. False, and nothing
    /// moves, while another holder has the camera.
    @discardableResult func holdCamera(_ holder: CameraHolder, _ next: Camera) -> Bool {
        if let cameraHolder, cameraHolder != holder { return false }
        if cameraHolder == nil {
            savedCamera = camera
            cameraHolder = holder
        }
        var placed = next
        placed.aspectRatio = camera.aspectRatio
        camera = placed
        view?.needsDisplay = true
        return true
    }

    /// Lets go of the camera `holder` holds, putting back the one it
    /// replaced (at the view's aspect now), or leaving the camera where the
    /// holder left it. Nothing happens unless `holder` holds it.
    func releaseCamera(_ holder: CameraHolder, restore: Bool) {
        guard cameraHolder == holder else { return }
        if restore, var restored = savedCamera {
            restored.aspectRatio = camera.aspectRatio
            camera = restored
        }
        savedCamera = nil
        cameraHolder = nil
        view?.needsDisplay = true
    }

    /// Replaces the orbit preview, or removes it with nil: `strip` is a
    /// line strip in the line pipeline's layout, `ticks` line pairs after it.
    func setCameraPathPreview(strip: [Float]?, ticks: [Float] = []) {
        let floats = (strip ?? []) + (strip == nil ? [] : ticks)
        if floats.isEmpty {
            cameraPathBuffer = nil
            cameraPathVertexCount = 0
            cameraPathStripCount = 0
        } else {
            cameraPathBuffer = device.makeBuffer(
                bytes: floats, length: floats.count * MemoryLayout<Float>.stride,
                options: .storageModeShared)
            cameraPathVertexCount = cameraPathBuffer == nil ? 0 : floats.count / 7
            cameraPathStripCount = cameraPathBuffer == nil ? 0 : (strip?.count ?? 0) / 7
        }
        view?.needsDisplay = true
    }

    private func drawCameraPath(encoder: MTLRenderCommandEncoder) {
        guard let pipeline = linePipeline, let buffer = cameraPathBuffer, cameraPathVertexCount > 1
        else { return }
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBuffer(buffer, offset: 0, index: 0)
        encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
        if cameraPathStripCount > 1 {
            encoder.drawPrimitives(
                type: .lineStrip, vertexStart: 0, vertexCount: cameraPathStripCount)
        }
        let ticks = cameraPathVertexCount - cameraPathStripCount
        if ticks >= 2 {
            encoder.drawPrimitives(
                type: .line, vertexStart: cameraPathStripCount, vertexCount: ticks - ticks % 2)
        }
    }

    private func drawStreetOverlay(encoder: MTLRenderCommandEncoder) {
        guard let pipeline = linePipeline, streetFillVertexCount > 0 || streetLineVertexCount > 0
        else { return }
        var street = Self.uniforms(uniforms, model: referenceModelMatrix)
        if isPlanLocked { encoder.setDepthStencilState(overlayDepthState) }
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBytes(&street, length: MemoryLayout<Uniforms>.stride, index: 1)
        if let fills = streetFillBuffer, streetFillVertexCount > 0 {
            encoder.setVertexBuffer(fills, offset: 0, index: 0)
            encoder.drawPrimitives(
                type: .triangle, vertexStart: 0, vertexCount: streetFillVertexCount)
        }
        if let lines = streetLineBuffer, streetLineVertexCount > 0 {
            encoder.setVertexBuffer(lines, offset: 0, index: 0)
            encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: streetLineVertexCount)
        }
        encoder.setDepthStencilState(depthStencilState)
    }

    /// The uniforms for geometry drawn through a model matrix: the camera's
    /// own, with the model folded into both matrices the shaders read.
    static func uniforms(_ base: Uniforms, model: simd_float4x4) -> Uniforms {
        var out = base
        out.modelViewProjection = base.modelViewProjection * model
        out.modelView = base.modelView * model
        return out
    }

    private func drawReferenceOverlay(encoder: MTLRenderCommandEncoder) {
        if residualPointCount > 0, let pipeline = pointCloudPipeline, let points = residualBuffer,
            let palette = residualPaletteBuffer
        {
            var scan = uniforms
            scan.padding.x = IntensityColouring.table.rawValue
            encoder.setDepthStencilState(residualDepthState)
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(points, offset: 0, index: 0)
            encoder.setVertexBytes(&scan, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.setFragmentBuffer(palette, offset: 0, index: 0)
            encoder.drawPrimitives(type: .point, vertexStart: 0, vertexCount: residualPointCount)
            encoder.setDepthStencilState(depthStencilState)
        }

        // Everything from Gerardus is in the site frame, scans included, so
        // one model matrix draws it all.
        var reference = Self.uniforms(uniforms, model: referenceModelMatrix)
        let shown = drawnReferenceVisibility

        if let pipeline = pointCloudPipeline, let palette = referencePaletteBuffer {
            reference.pointSize = pointSize * Self.referencePointScale
            // The palette code rides in the intensity slot; the table mode
            // looks it up in the reference's own palette.
            reference.padding.x = IntensityColouring.table.rawValue
            for (visible, buffer, count) in [
                (shown.aerial, referenceAerialBuffer, referenceAerialCount),
                (shown.registeredScans, referenceScanBuffer, referenceScanCount),
            ] {
                guard visible, let buffer, count > 0 else { continue }
                encoder.setRenderPipelineState(pipeline)
                encoder.setVertexBuffer(buffer, offset: 0, index: 0)
                encoder.setVertexBytes(&reference, length: MemoryLayout<Uniforms>.stride, index: 1)
                encoder.setFragmentBuffer(palette, offset: 0, index: 0)
                encoder.drawPrimitives(type: .point, vertexStart: 0, vertexCount: count)
            }
        }

        guard let pipeline = linePipeline else { return }
        // The ground mesh first, so the lines that lie on it draw over it.
        for (visible, buffer, count) in [
            (shown.groundMesh, referenceGroundMeshBuffer, referenceGroundMeshVertexCount),
            (shown.footprints, referenceFootprintBuffer, referenceFootprintVertexCount),
            (shown.boxes, referenceBoxBuffer, referenceBoxVertexCount),
            (shown.observed, referenceObservedBuffer, referenceObservedVertexCount),
            (shown.wallPlanes, referenceWallPlaneBuffer, referenceWallPlaneVertexCount),
            (shown.cityStreets, referenceCityStreetBuffer, referenceCityStreetVertexCount),
            (shown.kerbs, referenceKerbBuffer, referenceKerbVertexCount),
            (shown.buildings, referenceBuildingBuffer, referenceBuildingVertexCount),
            (shown.laneMarkings, referenceLaneMarkingBuffer, referenceLaneMarkingVertexCount),
            (
                shown.streetFurniture, referenceStreetFurnitureBuffer,
                referenceStreetFurnitureVertexCount
            ), (shown.trees, referenceTreeBuffer, referenceTreeVertexCount),
        ] {
            guard visible, let buffer, count > 0 else { continue }
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(buffer, offset: 0, index: 0)
            encoder.setVertexBytes(&reference, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: count)
        }
        // A standalone corridor uses identity. Alongside a prepared reference,
        // roads share its sensor pose after shifting their bundle's ENU origin.
        var road = roadUniforms
        drawRoadOverlay(encoder: encoder, pipeline: pipeline, uniforms: &road)
        // Roof fills last, so the lines behind a translucent roof still show
        // through it.
        if shown.buildings, let fills = referenceRoofFillBuffer, referenceRoofFillVertexCount >= 3 {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(fills, offset: 0, index: 0)
            encoder.setVertexBytes(&reference, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.drawPrimitives(
                type: .triangle, vertexStart: 0,
                vertexCount: referenceRoofFillVertexCount - referenceRoofFillVertexCount % 3)
        }
    }

    /// A BGRA8 texture as an image; nil for any other format.
    static func image(of texture: MTLTexture) -> CGImage? {
        guard texture.pixelFormat == .bgra8Unorm || texture.pixelFormat == .bgra8Unorm_srgb else {
            return nil
        }
        let w = texture.width
        let h = texture.height
        var bytes = [UInt8](repeating: 0, count: w * h * 4)
        texture.getBytes(
            &bytes, bytesPerRow: w * 4, from: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0)
        let info = CGBitmapInfo.byteOrder32Little.union(
            CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipFirst.rawValue))
        return bytes.withUnsafeMutableBytes { raw in
            CGContext(
                data: raw.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: info.rawValue)?.makeImage()
        }
    }

    /// The road surface, then its evidence over it.
    private func drawRoadOverlay(
        encoder: MTLRenderCommandEncoder, pipeline: MTLRenderPipelineState, uniforms: inout Uniforms
    ) {
        var calls = 0
        defer { roadDrawCalls = calls }
        let counts = roadCounts
        let layers: [(MTLBuffer?, Int, MTLPrimitiveType)] = [
            (roadFillBuffer, counts.fillVertexCount - counts.fillVertexCount % 3, .triangle),
            (roadWireBuffer, counts.wireVertexCount - counts.wireVertexCount % 2, .line),
            (roadGapBuffer, counts.gapVertexCount - counts.gapVertexCount % 2, .line),
            (
                roadBoundaryBuffer, counts.boundaryVertexCount - counts.boundaryVertexCount % 2,
                .line
            ), (roadCentreBuffer, counts.centreVertexCount - counts.centreVertexCount % 2, .line),
            (
                roadSelectionBuffer, counts.selectionVertexCount - counts.selectionVertexCount % 2,
                .line
            ),
        ]
        for (buffer, count, type) in layers {
            guard let buffer, count > 0 else { continue }
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(buffer, offset: 0, index: 0)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.drawPrimitives(type: type, vertexStart: 0, vertexCount: count)
            calls += 1
        }
    }

    // MARK: - Frame Update

    func setComparisonGeometry(_ geometry: ComparisonOverlay?, for matched: ComparisonSourceFrame?)
    {
        comparisonMatched = matched
        comparisonReplacesPrimary = geometry?.replacesPrimary == true
        func buffer(_ vertices: [Float]) -> MTLBuffer? {
            guard !vertices.isEmpty else { return nil }
            return device.makeBuffer(
                bytes: vertices, length: vertices.count * MemoryLayout<Float>.stride,
                options: .storageModeShared)
        }
        comparisonBoxes = geometry.flatMap { buffer($0.boxLines) }
        comparisonTrail = geometry.flatMap { buffer($0.trailLines) }
        comparisonDelta = geometry.flatMap { buffer($0.deltaLines) }
        comparisonBoxVertexCount = (geometry?.boxLines.count ?? 0) / 7
        comparisonTrailVertexCount = (geometry?.trailLines.count ?? 0) / 7
        comparisonDeltaVertexCount = (geometry?.deltaLines.count ?? 0) / 7
        view?.needsDisplay = true
    }

    private func drawComparison(encoder: MTLRenderCommandEncoder) {
        guard let matched = comparisonMatched, comparisonPrimary == matched,
            let pipeline = linePipeline, let depth = residualDepthState
        else { return }
        let layers = [
            (showBoxes, comparisonBoxes, comparisonBoxVertexCount),
            (showTrails, comparisonTrail, comparisonTrailVertexCount),
            (true, comparisonDelta, comparisonDeltaVertexCount),
        ]
        // Equal depth lets a coincident B dash be seen on top of A.
        encoder.setDepthStencilState(depth)
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
        for (visible, buffer, count) in layers where visible && count > 0 {
            if let buffer {
                encoder.setVertexBuffer(buffer, offset: 0, index: 0)
                encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: count)
            }
        }
        encoder.setDepthStencilState(depthStencilState)
    }

    /// Update the renderer with a new frame of data.
    func updateFrame(_ frame: FrameBundle) {
        if frame.frameType != .background { comparisonPrimary = ComparisonSourceFrame(frame) }
        let trace = PerformanceTrace.begin(
            "RendererUpdateFrame",
            "frame=\(frame.frameID) type=\(frame.frameType.rawValue) points=\(frame.pointCloud?.pointCount ?? 0)"
        )
        defer {
            trace.end(
                "boxes=\(boxInstanceCount) clusters=\(clusterInstanceCount) trailEdges=\(trailVertexCount / 2)"
            )
        }

        frameUpdateCount += 1

        // M3.5: Use composite renderer for split streaming
        compositeRenderer?.foregroundPointFilter =
            filterOnlyInBox
            ? { [weak self] x, y in self?.isPointInsideAnyBox(px: x, py: y) ?? false } : nil
        compositeRenderer?.processFrame(frame)

        // Legacy path: Update point cloud buffer directly for full frames
        if frame.frameType == .full, let pointCloud = frame.pointCloud {
            updatePointBuffer(pointCloud)
        }

        // M4: Update box instances from tracks
        if let tracks = frame.tracks { updateBoxInstances(tracks) }

        // M4: Update cluster instances
        if let clusters = frame.clusters { updateClusterInstances(clusters) }

        // Update trails
        updateTrailBuffer(frame.tracks ?? TrackSet())

        // M5: Update heading arrows from tracks + clusters
        updateHeadingArrows(tracks: frame.tracks, clusters: frame.clusters)

        // M6: Update debug overlays
        if showDebug, let debug = frame.debug {
            updateDebugOverlays(debug, tracks: frame.tracks)
        } else {
            debugLineVertexCount = 0
            ellipseVertexCount = 0
            ellipseSegments = []
        }

        // Request a redraw from the on-demand MTKView
        view?.needsDisplay = true
    }

    private var frameUpdateCount: Int = 0

    // M7: Buffer reallocation thresholds for pre-allocated buffer reuse
    private static let shrinkThreshold: Int = 4  // Shrink if buffer is >4x needed
    private static let growMargin: Float = 1.5  // Allocate 50% extra for headroom

    /// M7: Determine if a buffer should be reallocated.
    private func shouldReallocateBuffer(currentCapacity: Int, neededCount: Int) -> Bool {
        // Need to grow: current capacity insufficient
        if neededCount > currentCapacity { return true }
        // Should shrink: buffer is excessively large (>4x needed)
        if currentCapacity > neededCount * Self.shrinkThreshold && neededCount > 0 { return true }
        return false
    }

    /// M7: Calculate new buffer capacity with growth margin.
    private func calculateBufferCapacity(for count: Int) -> Int {
        return Int(Float(count) * Self.growMargin)
    }

    /// M7: Update point buffer using pre-allocated buffer reuse.
    /// Only reallocates when capacity is insufficient or excessively large.
    private func updatePointBuffer(_ pointCloud: PointCloudFrame) {
        let count = pointCloud.pointCount
        guard pointCloud.hasValidPointLayout, count > 0 else {
            pointCount = 0
            return
        }

        // M7: Check if we need to reallocate the buffer
        let neededVertices = count * 5  // 5 floats per vertex
        if pointBuffer == nil
            || shouldReallocateBuffer(
                currentCapacity: pointBufferCapacity, neededCount: neededVertices)
        {
            let newCapacity = calculateBufferCapacity(for: neededVertices)
            let bufferSize = newCapacity * MemoryLayout<Float>.stride
            if let newBuffer = device.makeBuffer(length: bufferSize, options: .storageModeShared) {
                pointBuffer = newBuffer
                pointBufferCapacity = newCapacity
            } else {
                // Allocation failed; ensure capacity metadata does not claim a valid buffer.
                pointBuffer = nil
                pointBufferCapacity = 0
                pointCount = 0
            }
        }

        // Copy data into buffer, optionally filtering foreground points outside boxes
        guard let buffer = pointBuffer else { return }
        let ptr = buffer.contents().bindMemory(to: Float.self, capacity: neededVertices)

        var outputCount = 0
        for i in 0..<count {
            var classification: Float = 0.0
            if i < pointCloud.classification.count {
                classification = Float(pointCloud.classification[i])
            }

            // When filterOnlyInBox is active, skip foreground points (classification=1)
            // that are not inside any visible track bounding box
            if filterOnlyInBox && classification == 1.0 {
                let px = pointCloud.x[i]
                let py = pointCloud.y[i]
                if !isPointInsideAnyBox(px: px, py: py) { continue }
            }

            ptr[outputCount * 5 + 0] = pointCloud.x[i]
            ptr[outputCount * 5 + 1] = pointCloud.y[i]
            ptr[outputCount * 5 + 2] = pointCloud.z[i]
            ptr[outputCount * 5 + 3] = Float(pointCloud.intensity[i]) / 255.0
            ptr[outputCount * 5 + 4] = classification
            outputCount += 1
        }

        pointCount = outputCount
    }

    /// Check if a 2D point (x,y) falls inside any visible track's bounding box.
    /// Uses the last known tracks (from updateBoxInstances) and respects hiddenTrackIDs.
    private func isPointInsideAnyBox(px: Float, py: Float) -> Bool {
        guard let tracks = _lastTracks else { return false }
        for track in tracks {
            let halfL = (track.bboxLength > 0 ? track.bboxLength : 1.0) * 0.5
            let halfW = (track.bboxWidth > 0 ? track.bboxWidth : 1.0) * 0.5
            let heading = track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad

            // Transform point into box-local coordinates (rotate by -heading)
            let dx = px - track.boxCentreX
            let dy = py - track.boxCentreY
            let cosH = cos(-heading)
            let sinH = sin(-heading)
            let localX = dx * cosH - dy * sinH
            let localY = dx * sinH + dy * cosH

            if abs(localX) <= halfL && abs(localY) <= halfW { return true }
        }
        return false
    }

    private func updateBoxInstances(_ trackSet: TrackSet) {
        // Cache tracks for hit testing (only visible ones)
        _lastTracks = trackSet.tracks.filter { !hiddenTrackIDs.contains($0.trackID) }

        // Each box instance: [transform matrix (16 floats) + colour (4 floats)]
        var instances = [Float]()

        for track in trackSet.tracks {
            // Skip filtered-out tracks
            if hiddenTrackIDs.contains(track.trackID) { continue }
            // Nothing of a site is drawn beyond its coverage.
            if let coverage = streamCoverage,
                simd_length(SIMD2(track.boxCentreX, track.boxCentreY)) >= coverage.radius
            {
                continue
            }
            // Build transform matrix
            // Dimensions use per-frame cluster (DBSCAN) OBB dimensions from proto
            // fields 18-20 (bbox_length / bbox_width / bbox_height).
            let scale = simd_float4x4(
                diagonal: simd_float4(
                    track.bboxLength > 0 ? track.bboxLength : 1.0,
                    track.bboxWidth > 0 ? track.bboxWidth : 1.0,
                    track.bboxHeight > 0 ? track.bboxHeight : 1.0, 1.0))

            // Use OBB heading for box orientation (aligns box to physical shape);
            // fall back to velocity heading if OBB heading unavailable.
            let boxHeading = track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
            let rotation = simd_float4x4(rotationZ: boxHeading)
            // The box model publishes the box's own centre; a legacy box is
            // drawn at the tracked position.
            let translation = simd_float4x4(
                translation: simd_float3(track.boxCentreX, track.boxCentreY, track.z))
            let transform = translation * rotation * scale

            // Add transform (16 floats)
            for col in 0..<4 { for row in 0..<4 { instances.append(transform[col][row]) } }

            // Add colour based on state (4 floats)
            // M6: Highlight selected track
            let isSelected = selectedTrackID == track.trackID
            if identityPin == track.trackID {
                instances.append(contentsOf: [1, 0.63, 0.15, track.alpha])
            } else if let colour = followingColour(track.trackID, alpha: track.alpha) {
                instances.append(contentsOf: [colour.x, colour.y, colour.z, colour.w])
            } else if isSelected {
                instances.append(1.0)  // r (white highlight)
                instances.append(1.0)  // g
                instances.append(1.0)  // b
                instances.append(track.alpha)  // alpha (supports fade-out)
            } else if let coverage = streamCoverage {
                // City mode: class colours only, faded at the coverage edge.
                let colour = ClassColour.colour(for: track.classLabel)
                let distance = simd_length(SIMD2(track.boxCentreX, track.boxCentreY))
                instances.append(colour.x)
                instances.append(colour.y)
                instances.append(colour.z)
                instances.append(track.alpha * coverage.opacity(atDistance: distance))
            } else if showHeadingSource {
                // Debug: colour by heading source to diagnose angular drift
                let colour = track.headingSource.colour
                instances.append(colour.r)
                instances.append(colour.g)
                instances.append(colour.b)
                instances.append(track.alpha)
            } else {
                let colour = track.state.colour
                instances.append(colour.r)
                instances.append(colour.g)
                instances.append(colour.b)
                instances.append(track.alpha)  // alpha (supports fade-out)
            }
        }

        if !instances.isEmpty {
            let bufferSize = instances.count * MemoryLayout<Float>.stride
            boxInstances = device.makeBuffer(
                bytes: instances, length: bufferSize, options: .storageModeShared)
            boxInstanceCount = instances.count / 20  // 20 floats per instance (16 transform + 4 colour)
        } else {
            boxInstanceCount = 0
        }
    }

    /// M4: Update cluster box instances.
    /// M5: Uses OBB (oriented bounding box) dimensions when available.
    private func updateClusterInstances(_ clusterSet: ClusterSet) {
        // Each box instance: [transform matrix (16 floats) + colour (4 floats)]
        var instances = [Float]()

        for cluster in clusterSet.clusters {
            let transform: simd_float4x4

            if let obb = cluster.obb {
                // M5: Use full OBB (centre, dimensions, heading)
                let scale = simd_float4x4(
                    diagonal: simd_float4(
                        obb.length > 0 ? obb.length : 0.5, obb.width > 0 ? obb.width : 0.5,
                        obb.height > 0 ? obb.height : 0.5, 1.0))

                let rotation = simd_float4x4(rotationZ: obb.headingRad)
                let translation = simd_float4x4(
                    translation: simd_float3(obb.centerX, obb.centerY, obb.centerZ))
                transform = translation * rotation * scale
            } else {
                // Fallback: AABB dimensions centred at centroid
                let scale = simd_float4x4(
                    diagonal: simd_float4(
                        cluster.aabbLength > 0 ? cluster.aabbLength : 0.5,
                        cluster.aabbWidth > 0 ? cluster.aabbWidth : 0.5,
                        cluster.aabbHeight > 0 ? cluster.aabbHeight : 0.5, 1.0))

                let translation = simd_float4x4(
                    translation: simd_float3(
                        cluster.centroidX, cluster.centroidY, cluster.centroidZ))
                transform = translation * scale
            }

            // Add transform (16 floats)
            for col in 0..<4 { for row in 0..<4 { instances.append(transform[col][row]) } }

            // Add colour: cyan/blue for clusters (4 floats)
            instances.append(0.0)  // r
            instances.append(0.8)  // g (cyan)
            instances.append(1.0)  // b
            instances.append(0.7)  // alpha (slightly transparent)
        }

        if !instances.isEmpty {
            let bufferSize = instances.count * MemoryLayout<Float>.stride
            clusterInstances = device.makeBuffer(
                bytes: instances, length: bufferSize, options: .storageModeShared)
            clusterInstanceCount = clusterSet.clusters.count
        } else {
            clusterInstanceCount = 0
        }
    }

    private func updateTrailBuffer(_ trackSet: TrackSet) {
        selectableTrails = trackSet
        // One pair per edge; neither absent samples nor support styles can
        // create a connecting strip. The helper also bounds imported history.
        let visibleIDs = Set(
            trackSet.tracks.filter { $0.state != .deleted && !hiddenTrackIDs.contains($0.trackID) }
                .map { $0.trackID })
        let edges = TrailGeometry.edges(
            trails: trackSet.trails, visibleIDs: visibleIDs, timestampNanos: trackSet.timestampNanos
        )
        var vertices: [Float] = []
        vertices.reserveCapacity(edges.count * 14)
        for edge in edges {
            let colour = edge.style.colour
            for point in [edge.start, edge.end] {
                vertices.append(contentsOf: [
                    point.x, point.y, point.z, colour.x, colour.y, colour.z, edge.alpha,
                ])
            }
        }
        let segments = vertices.isEmpty ? [] : [(start: 0, count: vertices.count / 7)]

        if !vertices.isEmpty {
            let bufferSize = vertices.count * MemoryLayout<Float>.stride
            trailVertices = device.makeBuffer(
                bytes: vertices, length: bufferSize, options: .storageModeShared)
            trailVertexCount = vertices.count / 7
            trailSegments = segments
        } else {
            trailVertexCount = 0
            trailSegments = []
        }
    }

    // MARK: - M5: Heading Arrows

    /// Generate heading arrow lines for tracks and clusters.
    /// Each arrow is a line from centre along heading direction with a fixed length.
    private func updateHeadingArrows(tracks: TrackSet?, clusters: ClusterSet?) {
        // Debug line format: [x, y, z, r, g, b, a] per vertex (7 floats)
        var vertices = [Float]()

        // Track heading arrows (green) — gated by showVelocity
        if showVelocity, let trackSet = tracks {
            for track in trackSet.tracks {
                if hiddenTrackIDs.contains(track.trackID) { continue }
                guard track.bboxHeadingRad != 0 || track.headingRad != 0 else { continue }
                // Prefer velocity-based heading (direction of travel) over PCA heading
                // for track arrows. PCA heading (bboxHeadingRad) is used for box rotation
                // but velocity heading better represents direction of motion.
                let heading = track.headingRad != 0 ? track.headingRad : track.bboxHeadingRad
                let arrowLength = max(track.bboxLength, track.bboxWidth, 1.0) * 0.8

                let tipX = track.x + cos(heading) * arrowLength
                let tipY = track.y + sin(heading) * arrowLength

                let isSelected = selectedTrackID == track.trackID
                let colour = track.state.colour
                let arrowAlpha = track.alpha * (isSelected ? 1.0 : 0.8)

                // Main arrow shaft
                vertices.append(contentsOf: [
                    track.x, track.y, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])
                vertices.append(contentsOf: [
                    tipX, tipY, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])

                // Arrowhead left
                let headAngle: Float = .pi / 6  // 30 degrees
                let headLen = arrowLength * 0.25
                let leftX = tipX - cos(heading - headAngle) * headLen
                let leftY = tipY - sin(heading - headAngle) * headLen
                vertices.append(contentsOf: [
                    tipX, tipY, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])
                vertices.append(contentsOf: [
                    leftX, leftY, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])

                // Arrowhead right
                let rightX = tipX - cos(heading + headAngle) * headLen
                let rightY = tipY - sin(heading + headAngle) * headLen
                vertices.append(contentsOf: [
                    tipX, tipY, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])
                vertices.append(contentsOf: [
                    rightX, rightY, track.z + 0.05, colour.r, colour.g, colour.b, arrowAlpha,
                ])
            }
        }

        // Cluster heading arrows (cyan, only when OBB is present)
        if showClusters, let clusterSet = clusters {
            for cluster in clusterSet.clusters {
                guard let obb = cluster.obb else { continue }
                let arrowLength = max(obb.length, obb.width, 0.5) * 0.6

                let tipX = obb.centerX + cos(obb.headingRad) * arrowLength
                let tipY = obb.centerY + sin(obb.headingRad) * arrowLength

                // Arrow shaft
                vertices.append(contentsOf: [
                    obb.centerX, obb.centerY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6,  // cyan
                ])
                vertices.append(contentsOf: [tipX, tipY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6])

                // Arrowhead
                let headAngle: Float = .pi / 6
                let headLen = arrowLength * 0.25
                let leftX = tipX - cos(obb.headingRad - headAngle) * headLen
                let leftY = tipY - sin(obb.headingRad - headAngle) * headLen
                let rightX = tipX - cos(obb.headingRad + headAngle) * headLen
                let rightY = tipY - sin(obb.headingRad + headAngle) * headLen

                vertices.append(contentsOf: [tipX, tipY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6])
                vertices.append(contentsOf: [leftX, leftY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6])
                vertices.append(contentsOf: [tipX, tipY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6])
                vertices.append(contentsOf: [
                    rightX, rightY, obb.centerZ + 0.05, 0.0, 0.8, 1.0, 0.6,
                ])
            }
        }

        if !vertices.isEmpty {
            let bufferSize = vertices.count * MemoryLayout<Float>.stride
            headingArrowVertices = device.makeBuffer(
                bytes: vertices, length: bufferSize, options: .storageModeShared)
            headingArrowVertexCount = vertices.count / 7  // 7 floats per vertex
        } else {
            headingArrowVertexCount = 0
        }
    }

    // MARK: - M6: Debug Overlays

    /// Generate debug overlay geometry from DebugOverlaySet.
    private func updateDebugOverlays(_ debug: DebugOverlaySet, tracks: TrackSet?) {
        // Build a track position lookup for association lines
        var trackPositions: [String: (x: Float, y: Float, z: Float)] = [:]
        if let trackSet = tracks {
            for track in trackSet.tracks {
                trackPositions[track.trackID] = (x: track.x, y: track.y, z: track.z)
            }
        }

        // Debug line format: [x, y, z, r, g, b, a] per vertex (7 floats)
        var lineVertices = [Float]()

        // Association lines (dashed: accepted=solid green, rejected=dashed red)
        if showAssociation {
            for candidate in debug.associationCandidates {
                guard let trackPos = trackPositions[candidate.trackID] else { continue }

                // We need cluster positions - derive from residual measured positions
                // For now, draw from track to a point offset by distance in an estimated direction
                // This is a simplification; full implementation would need cluster centroids
                let colour: (r: Float, g: Float, b: Float, a: Float) =
                    candidate.accepted
                    ? (0.0, 1.0, 0.0, 0.7)  // green for accepted
                    : (1.0, 0.3, 0.3, 0.4)  // red for rejected

                // Look for matching residual to get measured position
                if let residual = debug.residuals.first(where: { $0.trackID == candidate.trackID })
                {
                    lineVertices.append(contentsOf: [
                        trackPos.x, trackPos.y, trackPos.z + 0.1, colour.r, colour.g, colour.b,
                        colour.a,
                    ])
                    lineVertices.append(contentsOf: [
                        residual.measuredX, residual.measuredY, trackPos.z + 0.1, colour.r,
                        colour.g, colour.b, colour.a,
                    ])
                }
            }
        }

        // Residual vectors (predicted → measured, magenta)
        if showResiduals {
            for residual in debug.residuals {
                let z: Float = trackPositions[residual.trackID]?.z ?? 0.1

                // Predicted position (yellow dot end)
                lineVertices.append(contentsOf: [
                    residual.predictedX, residual.predictedY, z + 0.15, 1.0, 0.8, 0.0, 0.8,  // yellow (predicted)
                ])
                // Measured position (magenta dot end)
                lineVertices.append(contentsOf: [
                    residual.measuredX, residual.measuredY, z + 0.15, 1.0, 0.0, 1.0, 0.8,  // magenta (measured)
                ])
            }
        }

        if !lineVertices.isEmpty {
            let bufferSize = lineVertices.count * MemoryLayout<Float>.stride
            debugLineVertices = device.makeBuffer(
                bytes: lineVertices, length: bufferSize, options: .storageModeShared)
            debugLineVertexCount = lineVertices.count / 7
        } else {
            debugLineVertexCount = 0
        }

        // Gating ellipses (rendered as line strips approximating ellipses)
        if showGating {
            var ellipseVerts = [Float]()
            var segments: [(start: Int, count: Int)] = []
            let segmentCount = 32  // segments per ellipse

            for ellipse in debug.gatingEllipses {
                let segmentStart = ellipseVerts.count / 7
                let z: Float = trackPositions[ellipse.trackID]?.z ?? 0.1

                let isSelected = selectedTrackID == ellipse.trackID

                for i in 0...segmentCount {
                    let angle = Float(i) / Float(segmentCount) * 2.0 * .pi

                    // Ellipse point in local frame
                    let localX = ellipse.semiMajor * cos(angle)
                    let localY = ellipse.semiMinor * sin(angle)

                    // Rotate by ellipse rotation
                    let cosR = cos(ellipse.rotationRad)
                    let sinR = sin(ellipse.rotationRad)
                    let worldX = ellipse.centerX + localX * cosR - localY * sinR
                    let worldY = ellipse.centerY + localX * sinR + localY * cosR

                    ellipseVerts.append(contentsOf: [
                        worldX, worldY, z + 0.12, 0.3, 0.6, 1.0, isSelected ? 0.9 : 0.5,  // light blue
                    ])
                }

                segments.append((start: segmentStart, count: segmentCount + 1))
            }

            if !ellipseVerts.isEmpty {
                let bufferSize = ellipseVerts.count * MemoryLayout<Float>.stride
                ellipseVertices = device.makeBuffer(
                    bytes: ellipseVerts, length: bufferSize, options: .storageModeShared)
                ellipseVertexCount = ellipseVerts.count / 7
                ellipseSegments = segments
            } else {
                ellipseVertexCount = 0
                ellipseSegments = []
            }
        } else {
            ellipseVertexCount = 0
            ellipseSegments = []
        }
    }

    // MARK: - MTKViewDelegate

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        camera.aspectRatio = Float(size.width / size.height)
    }

    /// Hands `completion` the next frame as an image. The drawable must be
    /// readable, so the view stops being framebuffer-only (a one-time cost).
    func captureNextFrame(_ completion: @escaping (CGImage?) -> Void) {
        view?.framebufferOnly = false
        pendingCapture = completion
        view?.needsDisplay = true
    }

    /// Draws on the display's cadence instead of on demand, calling `tick` at
    /// the start of each frame, or goes back to on-demand drawing with nil.
    /// The driving view uses it so its pace is the display's, not a timer's.
    func setContinuousDrawing(tick: (() -> Void)?) {
        frameTick = tick
        guard let view else { return }
        if tick != nil {
            view.preferredFramesPerSecond = 60
            view.enableSetNeedsDisplay = false
            view.isPaused = false
        } else {
            view.isPaused = true
            view.enableSetNeedsDisplay = true
            view.needsDisplay = true
        }
    }

    func draw(in view: MTKView) {
        frameTick?()
        let frameStart = CACurrentMediaTime()
        let interval = lastFrameStart.map { frameStart - $0 } ?? 0
        lastFrameStart = frameStart
        let trace = PerformanceTrace.begin(
            "MetalDraw",
            "points=\(pointCount) bg=\(compositeRenderer?.getStats().background ?? 0) fg=\(compositeRenderer?.getStats().foreground ?? pointCount)"
        )
        defer {
            trace.end(
                "boxes=\(boxInstanceCount) clusters=\(clusterInstanceCount) debug=\(showDebug)")
        }

        guard let drawable = view.currentDrawable,
            let descriptor = view.currentRenderPassDescriptor,
            let commandBuffer = commandQueue.makeCommandBuffer(),
            let encoder = commandBuffer.makeRenderCommandEncoder(descriptor: descriptor)
        else { return }

        recentreOriginIfNeeded()
        // Update uniforms
        // The stream is drawn in its sensor's frame, placed in the world by
        // `streamWorldFromSensor`: identity in the sensor's own frame, the
        // site's sensor-to-city in city mode.
        let stream = streamModel
        uniforms.modelViewProjection = camera.projectionMatrix * camera.viewMatrix * stream
        uniforms.modelView = camera.viewMatrix * stream
        uniforms.padding.y = streamCoverage?.radius ?? 0
        uniforms.pointSize = pointSize
        uniforms.time = Float(CACurrentMediaTime() - startTime)
        uniforms.padding.x = intensityColouring.rawValue

        encoder.setDepthStencilState(depthStencilState)

        // The city first: opaque context for everything drawn over it.
        drawCityTiles(encoder: encoder, viewportHeight: Double(view.drawableSize.height))
        publishCityOverlay(size: view.bounds.size)

        drawCoverageRing(encoder: encoder)

        // Draw ground grid first (behind everything)
        if showGrid, streamCoverage == nil, let pipeline = linePipeline, let gridBuf = gridVertices,
            gridVertexCount > 0
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(gridBuf, offset: 0, index: 0)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.drawPrimitives(type: .line, vertexStart: 0, vertexCount: gridVertexCount)
        }

        // Draw point cloud
        if showPoints || showBackground, let pipeline = pointCloudPipeline {
            if intensityTableBuffer == nil {
                intensityTableBuffer = intensityTable.withUnsafeBytes { table in
                    device.makeBuffer(bytes: table.baseAddress!, length: table.count, options: [])
                }
            }
            encoder.setFragmentBuffer(intensityTableBuffer, offset: 0, index: 0)
            // M3.5: Use composite renderer if available
            if let composite = compositeRenderer {
                // Advance background crossfade transition before rendering
                let transitioning = composite.advanceTransition()
                composite.render(
                    encoder: encoder, pipeline: pipeline, uniforms: &uniforms,
                    drawBackground: showBackground, drawForeground: showPoints)
                // Keep redrawing while transition blends positions
                if transitioning { view.needsDisplay = true }
            } else if showPoints, let buffer = pointBuffer, pointCount > 0 {
                // Legacy path: single buffer
                encoder.setRenderPipelineState(pipeline)
                encoder.setVertexBuffer(buffer, offset: 0, index: 0)
                encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
                encoder.drawPrimitives(type: .point, vertexStart: 0, vertexCount: pointCount)
            }
        }

        drawReferenceOverlay(encoder: encoder)
        drawStreetOverlay(encoder: encoder)
        drawCameraPath(encoder: encoder)
        drawFollowingReview(encoder: encoder)

        // M4: Draw cluster boxes first (behind tracks)
        if showClusters, let pipeline = boxPipeline, let boxVerts = boxVertices,
            let instances = clusterInstances, clusterInstanceCount > 0
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(boxVerts, offset: 0, index: 0)
            encoder.setVertexBuffer(instances, offset: 0, index: 1)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 2)
            encoder.drawPrimitives(
                type: .line, vertexStart: 0, vertexCount: boxVertexCount,
                instanceCount: clusterInstanceCount)
        }

        // Draw track boxes (on top of clusters)
        if showBoxes, !comparisonDiffIsCurrent, let pipeline = boxPipeline,
            let boxVerts = boxVertices, let instances = boxInstances, boxInstanceCount > 0
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(boxVerts, offset: 0, index: 0)
            encoder.setVertexBuffer(instances, offset: 0, index: 1)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 2)
            // Draw wireframe boxes as lines (24 vertices per box = 12 edges)
            encoder.drawPrimitives(
                type: .line, vertexStart: 0, vertexCount: boxVertexCount,
                instanceCount: boxInstanceCount)
        }

        if let pipeline = boxPipeline, let boxVerts = boxVertices,
            let instances = overlayBoxInstances, !overlayBoxes.isEmpty
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(boxVerts, offset: 0, index: 0)
            encoder.setVertexBuffer(instances, offset: 0, index: 1)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 2)
            encoder.drawPrimitives(
                type: .line, vertexStart: 0, vertexCount: boxVertexCount,
                instanceCount: overlayBoxes.count)
        }

        drawNearbySites(encoder: encoder)

        // Draw disconnected trail edges with support/stage colours.
        if showTrails, !comparisonDiffIsCurrent, let pipeline = trailPipeline,
            let vertices = trailVertices, !trailSegments.isEmpty
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(vertices, offset: 0, index: 0)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)

            // Independent vertex pairs preserve gaps and dash geometry.
            for segment in trailSegments {
                encoder.drawPrimitives(
                    type: .line, vertexStart: segment.start, vertexCount: segment.count)
            }
        }

        drawComparison(encoder: encoder)

        // M5: Draw heading arrows
        if showVelocity || showClusters, let pipeline = linePipeline,
            let vertices = headingArrowVertices, headingArrowVertexCount > 0
        {
            encoder.setRenderPipelineState(pipeline)
            encoder.setVertexBuffer(vertices, offset: 0, index: 0)
            encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
            encoder.drawPrimitives(
                type: .line, vertexStart: 0, vertexCount: headingArrowVertexCount)
        }

        // M6: Draw debug overlays
        if showDebug, let pipeline = linePipeline {
            // Debug lines (association lines + residual vectors)
            if let vertices = debugLineVertices, debugLineVertexCount > 0 {
                encoder.setRenderPipelineState(pipeline)
                encoder.setVertexBuffer(vertices, offset: 0, index: 0)
                encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
                encoder.drawPrimitives(
                    type: .line, vertexStart: 0, vertexCount: debugLineVertexCount)
            }

            // Gating ellipses (line strips)
            if let vertices = ellipseVertices, !ellipseSegments.isEmpty {
                encoder.setRenderPipelineState(pipeline)
                encoder.setVertexBuffer(vertices, offset: 0, index: 0)
                encoder.setVertexBytes(&uniforms, length: MemoryLayout<Uniforms>.stride, index: 1)
                for segment in ellipseSegments {
                    encoder.drawPrimitives(
                        type: .lineStrip, vertexStart: segment.start, vertexCount: segment.count)
                }
            }
        }

        encoder.endEncoding()
        commandBuffer.present(drawable)
        if let capture = pendingCapture {
            pendingCapture = nil
            let texture = drawable.texture
            commandBuffer.addCompletedHandler { _ in
                DispatchQueue.main.async { capture(Self.image(of: texture)) }
            }
        }
        if let sink = frameTimingSink {
            let encodeMs = (CACurrentMediaTime() - frameStart) * 1000
            commandBuffer.addCompletedHandler { buffer in
                let gpuMs = max(0, buffer.gpuEndTime - buffer.gpuStartTime) * 1000
                sink(interval, encodeMs, gpuMs)
            }
        }
        commandBuffer.commit()
    }

    // MARK: - Camera Controls

    /// Handle mouse/trackpad drag for camera orbit or pan.
    /// Metres the view moves for one point of drag at the orbit target: the
    /// height of the view frustum there over the view's height, so the
    /// ground under the pointer follows it at any distance. A fixed step
    /// barely moved the city overview, kilometres away.
    func panMetresPerPoint(viewHeight: CGFloat) -> Float {
        let distance = max(length(camera.position - camera.target), Camera.minDistance)
        let height = Float(viewHeight > 0 ? viewHeight : 800)
        return 2 * distance * tan(camera.fov * .pi / 360) / height
    }

    func handleMouseDrag(
        deltaX: CGFloat, deltaY: CGFloat, isRightButton: Bool, shiftHeld: Bool,
        viewHeight: CGFloat = 0
    ) {
        // The plan view's pan and zoom are the street painter's, and it does
        // not turn.
        guard !isPlanLocked else { return }
        // The operator's hand ends a flight, which would otherwise put the
        // camera back on its path every frame.
        cancelFlight()
        if isRightButton || shiftHeld {
            // Pan: move camera and target together in screen space
            let sensitivity = panMetresPerPoint(viewHeight: viewHeight)
            let viewDir = normalize(camera.position - camera.target)
            let right = normalize(cross(camera.up, viewDir))
            // Compute screen-space up (perpendicular to both view direction and right)
            // rather than using world up, so vertical drag pans vertically on screen
            let screenUp = normalize(cross(viewDir, right))

            let offset =
                right * Float(-deltaX) * sensitivity + screenUp * Float(-deltaY) * sensitivity
            camera.position += offset
            camera.target += offset
        } else {
            // Orbit: rotate around target
            let sensitivity: Float = 0.005

            // Horizontal rotation (azimuth) around up axis
            let azimuthDelta = Float(-deltaX) * sensitivity

            // Vertical rotation (elevation)
            let elevationDelta = Float(-deltaY) * sensitivity

            // Get current camera offset from target
            var offset = camera.position - camera.target
            let distance = length(offset)

            // Convert to spherical coordinates
            let currentElevation = asin(offset.z / distance)
            let currentAzimuth = atan2(offset.y, offset.x)

            // Apply deltas
            let newAzimuth = currentAzimuth + azimuthDelta
            let newElevation = max(
                -.pi / 2 + 0.1, min(.pi / 2 - 0.1, currentElevation + elevationDelta))

            // Convert back to cartesian
            offset = simd_float3(
                distance * cos(newElevation) * cos(newAzimuth),
                distance * cos(newElevation) * sin(newAzimuth), distance * sin(newElevation))

            camera.position = camera.target + offset
        }
    }

    /// Handle scroll wheel or pinch for zoom.
    func handleZoom(delta: CGFloat) {
        guard !isPlanLocked else { return }
        cancelFlight()
        let sensitivity: Float = 0.1
        let zoomFactor = 1.0 - Float(delta) * sensitivity

        // Move camera toward/away from target
        var offset = camera.position - camera.target
        let newDistance = max(
            Camera.minDistance, min(Camera.maxDistance, length(offset) * zoomFactor))
        offset = normalize(offset) * newDistance
        camera.position = camera.target + offset
    }

    /// Frames a point of the reference's site frame: the camera looks at it,
    /// through the reference's model matrix, from `RefinementSummary`'s
    /// focus distance along the direction it looks in now.
    func focusCamera(onSitePoint point: SIMD3<Double>) {
        guard !isPlanLocked else { return }
        let placed = RefinementSummary.focus(
            sitePoint: point, model: referenceModelMatrix, cameraPosition: camera.position,
            cameraTarget: camera.target)
        camera.position = placed.position
        camera.target = placed.target
        view?.needsDisplay = true
    }

    /// Reset camera to default view.
    func resetCamera() {
        camera.position = simd_float3(0, -30, 20)
        camera.target = simd_float3(0, 10, 0)
        camera.up = simd_float3(0, 0, 1)
    }

    /// Clear all transient data (clusters, tracks, boxes, trails, points) while preserving the grid.
    func clearTransientData() {
        comparisonPrimary = nil
        setComparisonGeometry(nil, for: nil)
        // Point cloud
        compositeRenderer?.clearCache()
        pointBuffer = nil
        pointCount = 0
        pointBufferCapacity = 0

        // Boxes
        boxVertices = nil
        boxVertexCount = 0
        boxInstances = nil
        boxInstanceCount = 0

        // Clusters
        clusterInstances = nil
        clusterInstanceCount = 0

        // Trails
        trailVertices = nil
        trailVertexCount = 0
        trailSegments = []

        // Heading arrows
        headingArrowVertices = nil
        headingArrowVertexCount = 0

        // Debug overlays
        debugLineVertices = nil
        debugLineVertexCount = 0
        ellipseVertices = nil
        ellipseVertexCount = 0
        ellipseSegments = []

        // Track selection
        _lastTracks = nil
        selectableTrails = nil
        identityPin = nil
        selectedTrackID = nil
        setFollowingReviewOverlay(FollowingReviewOverlay())
    }

    /// The site whose geometry the renderer holds; "" before one is chosen.
    private(set) var siteID = ""

    /// A site switch: drops everything drawn for the site being left (its
    /// stream, its background cache, its reference geometry, residuals and
    /// street marks) so none of it is drawn at the next site. The camera and
    /// the display settings are the operator's and stay.
    func leaveSite(for next: SiteContext) {
        clearTransientData()
        setReferenceOverlay(nil)
        setReferenceModelMatrix(matrix_identity_float4x4)
        setResidualOverlay(nil, palette: [])
        setStreetOverlay(nil)
        setOverlayBoxes([])
        if cameraHolder == .plan { exitPlanView() }
        siteID = next.siteID
        currentSite = next.site
        applySitePlacement()
    }

    // MARK: - City mode

    /// The site the stream is from, for placing it.
    private(set) var currentSite: CitySite?
    /// City mode: the world frame is the city's, the origin follows the
    /// camera, and the stream is drawn by its site's sensor-to-city.
    private(set) var isCityMode = false
    /// The camera in the site's own frame when city mode began.
    private var cameraBeforeCity: Camera?
    /// The index's sites, for the markers.
    var citySites: [CitySite] = [] { didSet { view?.needsDisplay = true } }
    /// What city mode lays over the view, each frame it changes.
    var onCityOverlay: ((CityOverlay) -> Void)?
    private var lastOverlay = CityOverlay()
    private var flight: (path: CityFlight, start: CFTimeInterval)?
    private var flightTimer: Timer?

    /// Places the stream and the city for the current site and mode.
    private func applySitePlacement() {
        let site = currentSite
        if isCityMode {
            placeCityTiles(worldFromCity: matrix_identity_double4x4)
            if let sensorToCity = site?.sensorToCity {
                streamWorldFromSensor = sensorToCity
                streamCoverage = .standard
            } else {
                // A site without an accepted pose is never drawn as placed.
                streamWorldFromSensor = matrix_identity_double4x4
                streamCoverage = .hidden
            }
        } else {
            // In a placed site's own frame the city is drawn around its sensor.
            placeCityTiles(worldFromCity: site?.sensorToCity?.inverse)
            streamWorldFromSensor = matrix_identity_double4x4
            streamCoverage = nil
        }
        cityFade = site?.sensorCityPosition.map { ($0, 60, SiteCoverage.vectorRadiusM) }
    }

    /// Enters or leaves city mode. The world frame changes, so the camera is
    /// put over the current site (or the city's middle), or back to the
    /// sensor's default view.
    func setCityMode(_ on: Bool, overview centre: SIMD3<Double>? = nil) {
        guard on != isCityMode else { return }
        cancelFlight()
        if cameraHolder == .plan { exitPlanView() }
        isCityMode = on
        recentresOrigin = on
        applySitePlacement()
        if on {
            cameraBeforeCity = camera
            let focus = currentSite?.sensorCityPosition ?? centre ?? .zero
            origin.anchor = focus.rounded(.toNearestOrEven)
            let offset =
                currentSite?.isPlaced == true
                ? CityFlight.arrivalOffset : SIMD3<Double>(0, -4_000, 7_000)
            camera.target = origin.local(focus)
            camera.position = origin.local(focus + offset)
            camera.up = SIMD3(0, 0, 1)
        } else {
            origin.anchor = .zero
            nearby = []
            onCityOverlay?(CityOverlay())
            lastOverlay = CityOverlay()
            // The site's own frame again: the view the operator had there.
            if let kept = cameraBeforeCity { camera = kept }
            cameraBeforeCity = nil
        }
        view?.needsDisplay = true
    }

    /// Flies the camera to look at `target` (world frame) from `eyeOffset`.
    func fly(to target: SIMD3<Double>, eyeOffset: SIMD3<Double> = CityFlight.arrivalOffset) {
        let path = CityFlight(
            fromTarget: origin.world(camera.target), fromEye: origin.world(camera.position),
            toTarget: target, toEyeOffset: eyeOffset)
        flight = (path, CACurrentMediaTime())
        flightTimer?.invalidate()
        flightTimer = Timer.scheduledTimer(withTimeInterval: 1.0 / 60, repeats: true) {
            [weak self] _ in self?.advanceFlight(now: CACurrentMediaTime())
        }
    }

    var isFlying: Bool { flight != nil }

    /// Moves the camera along the flight to `now`; ends it at the end.
    func advanceFlight(now: CFTimeInterval) {
        guard let flight else { return }
        let t = (now - flight.start) / flight.path.duration
        let at = flight.path.at(t)
        camera.target = origin.local(at.target)
        camera.position = origin.local(at.eye)
        recentreOriginIfNeeded()
        view?.needsDisplay = true
        if t >= 1 { cancelFlight() }
    }

    func cancelFlight() {
        flight = nil
        flightTimer?.invalidate()
        flightTimer = nil
    }

    /// The markers and street names over the view, for a view of `size`
    /// points.
    func cityOverlay(size: CGSize) -> CityOverlay {
        guard isCityMode, size.width > 0, size.height > 0 else { return CityOverlay() }
        let vp = camera.projectionMatrix * camera.viewMatrix
        var overlay = CityOverlay()
        for site in citySites {
            guard let at = site.sensorCityPosition ?? site.markerCityENU,
                let screen = CityOverlayLayout.project(
                    origin.local(at), viewProjection: vp, size: size)
            else { continue }
            overlay.markers.append(
                CityMarker(
                    id: site.id, title: site.title, date: site.recordedOn ?? "", clock: nil,
                    placed: site.isPlaced, focused: site.id == currentSite?.id, screen: screen))
        }
        var streets = [ScreenStreetLabel]()
        for tile in cityTiles.drawable(cityTiles.lastSelection) {
            for (i, label) in tile.labels.enumerated() {
                let anchor = tile.origin + SIMD3<Double>(label.anchor)
                let b = Double(label.bearingDeg) * .pi / 180
                let along = anchor + SIMD3(sin(b), cos(b), 0) * 10
                guard
                    let a = CityOverlayLayout.project(
                        origin.local(anchor), viewProjection: vp, size: size, margin: 0),
                    let c = CityOverlayLayout.project(
                        origin.local(along), viewProjection: vp, size: size, margin: 400)
                else { continue }
                let arterial = ["1", "2", "3"].contains(label.streetClass)
                streets.append(
                    ScreenStreetLabel(
                        id: "\(tile.id)#\(i)", name: label.name, screen: a,
                        angleDeg: CityOverlayLayout.angle(from: a, to: c), arterial: arterial))
            }
        }
        overlay.streets = CityOverlayLayout.thin(streets)
        return overlay
    }

    private func publishCityOverlay(size: CGSize) {
        guard isCityMode, let onCityOverlay else { return }
        let overlay = cityOverlay(size: size)
        guard overlay != lastOverlay else { return }
        lastOverlay = overlay
        onCityOverlay(overlay)
    }

    /// Whether the site draws its own buildings near its sensor: in its own
    /// view, once its measured buildings or roofs have arrived from
    /// Gerardus (they load with Align, and a cold site's take minutes). The
    /// settled background does not count: it is points, not buildings, and
    /// fading the city for it left the site empty until Align. In city mode
    /// the city tiles are the buildings, so never.
    var siteDrawsOwnSurroundings: Bool {
        !isCityMode && (referenceBuildingVertexCount > 0 || referenceRoofFillVertexCount > 0)
    }

    /// The fade the city's buildings get now: around the played site's
    /// sensor once the site draws its own buildings, else none.
    var cityBuildingFade: (centre: SIMD3<Double>, inner: Float, outer: Float)? {
        siteDrawsOwnSurroundings ? cityFade : nil
    }

    /// The reference layers drawn now: the operator's choice, except that in
    /// city mode the city tiles are the buildings, so the site's own
    /// buildings and roofs, footprints and DataSF boxes are not drawn over
    /// them. They are placed through the site's own pose and would not line
    /// up with the tiles. The site's points, streets and markings still are.
    var drawnReferenceVisibility: ReferenceVisibility {
        var shown = referenceVisibility
        if isCityMode {
            shown.buildings = false
            shown.footprints = false
            shown.boxes = false
        }
        return shown
    }

    /// Whether anything of a site is still held: for the switch tests.
    var holdsSiteGeometry: Bool {
        pointCount > 0 || boxInstanceCount > 0 || trailVertexCount > 0
            || (compositeRenderer?.getStats().total ?? 0) > 0 || referenceAerialCount > 0
            || referenceFootprintVertexCount > 0 || referenceBuildingVertexCount > 0
            || referenceCityStreetVertexCount > 0 || referenceGroundMeshVertexCount > 0
            || residualPointCount > 0 || streetFillVertexCount > 0 || streetLineVertexCount > 0
    }

    /// M3.5: Get background cache status for UI display.
    func getCacheStatus() -> String {
        compositeRenderer?.cacheStatus ?? "Not using split streaming"
    }

    /// M6: Hit test tracks at a screen position.
    /// First checks if the click is inside a projected bounding box, then falls back
    /// to nearest-centre-point proximity test.
    func hitTestTrack(at point: CGPoint, viewSize: CGSize) -> String? {
        guard let tracks = _lastTracks, !tracks.isEmpty else { return nil }

        let mvp = camera.projectionMatrix * camera.viewMatrix * streamModel
        let halfWidth = Float(viewSize.width) * 0.5
        let halfHeight = Float(viewSize.height) * 0.5

        // Helper: project a world point to screen coordinates
        func projectToScreen(_ worldPos: simd_float3) -> (x: Float, y: Float, visible: Bool) {
            let clip = mvp * simd_float4(worldPos.x, worldPos.y, worldPos.z, 1.0)
            guard clip.w > 0 else { return (0, 0, false) }
            let sx = (clip.x / clip.w + 1.0) * halfWidth
            let sy = (clip.y / clip.w + 1.0) * halfHeight
            return (sx, sy, true)
        }

        let clickX = Float(point.x)
        let clickY = Float(point.y)

        // Pass 1: Check if click is inside any projected bounding box
        for track in tracks {
            let boxHeading = track.bboxHeadingRad != 0 ? track.bboxHeadingRad : track.headingRad
            let halfL = (track.bboxLength > 0 ? track.bboxLength : 1.0) * 0.5
            let halfW = (track.bboxWidth > 0 ? track.bboxWidth : 1.0) * 0.5
            let cosH = cos(boxHeading)
            let sinH = sin(boxHeading)

            // 4 corners of the box base in world space
            let cx = track.boxCentreX
            let cy = track.boxCentreY
            let corners: [simd_float3] = [
                simd_float3(
                    cx + cosH * halfL - sinH * halfW, cy + sinH * halfL + cosH * halfW, track.z),
                simd_float3(
                    cx + cosH * halfL + sinH * halfW, cy + sinH * halfL - cosH * halfW, track.z),
                simd_float3(
                    cx - cosH * halfL + sinH * halfW, cy - sinH * halfL - cosH * halfW, track.z),
                simd_float3(
                    cx - cosH * halfL - sinH * halfW, cy - sinH * halfL + cosH * halfW, track.z),
            ]

            // Project corners to screen
            var screenCorners = [(Float, Float)]()
            var allVisible = true
            for c in corners {
                let p = projectToScreen(c)
                if !p.visible {
                    allVisible = false
                    break
                }
                screenCorners.append((p.x, p.y))
            }
            guard allVisible, screenCorners.count == 4 else { continue }

            // Point-in-polygon test (convex quad)
            if pointInConvexPolygon(px: clickX, py: clickY, vertices: screenCorners) {
                return track.trackID
            }
        }

        // Pass 2: Fall back to nearest centre point
        let tolerance: Float = 20.0
        var bestTrackID: String?
        var bestDistance: Float = tolerance

        for track in tracks {
            let p = projectToScreen(simd_float3(track.x, track.y, track.z))
            guard p.visible else { continue }

            let dx = p.x - clickX
            let dy = p.y - clickY
            let distance = sqrt(dx * dx + dy * dy)

            if distance < bestDistance {
                bestDistance = distance
                bestTrackID = track.trackID
            }
        }

        if let bestTrackID { return bestTrackID }
        // Only lines actually drawn by the trail builder can be picked.
        guard showTrails, let trailSet = selectableTrails else { return nil }
        let visible = Set(tracks.filter { $0.state != .deleted }.map(\.trackID))
        let byID = Dictionary(grouping: trailSet.trails, by: \.trackID)
        let click = SIMD2(clickX, clickY)
        bestDistance = 8
        for (id, trails) in byID where visible.contains(id) {
            for edge in TrailGeometry.edges(
                trails: trails, visibleIDs: [id], timestampNanos: trailSet.timestampNanos)
            {
                let start = projectToScreen(edge.start)
                let end = projectToScreen(edge.end)
                guard start.visible && end.visible else { continue }
                let a = SIMD2(start.x, start.y)
                let delta = SIMD2(end.x, end.y) - a
                let length = simd_length_squared(delta)
                guard length > 0 else { continue }
                let fraction = min(1, max(0, simd_dot(click - a, delta) / length))
                let distance = simd_distance(a + delta * fraction, click)
                if distance < bestDistance {
                    bestDistance = distance
                    bestTrackID = id
                }
            }
        }
        return bestTrackID
    }

    /// Test if a point is inside a convex polygon using cross-product winding.
    private func pointInConvexPolygon(px: Float, py: Float, vertices: [(Float, Float)]) -> Bool {
        let n = vertices.count
        guard n >= 3 else { return false }
        var sign: Float = 0
        for i in 0..<n {
            let (ax, ay) = vertices[i]
            let (bx, by) = vertices[(i + 1) % n]
            let cross = (bx - ax) * (py - ay) - (by - ay) * (px - ax)
            if cross != 0 {
                if sign == 0 {
                    sign = cross > 0 ? 1 : -1
                } else if (cross > 0 ? 1 : -1) != Int(sign) {
                    return false
                }
            }
        }
        return true
    }

    private var _lastTracks: [Track]?

    /// M3.5: Get point cloud statistics.
    func getPointCloudStats() -> (background: Int, foreground: Int, total: Int) {
        compositeRenderer?.getStats() ?? (background: 0, foreground: pointCount, total: pointCount)
    }

    // MARK: - Track Label Projection

    /// Label data projected to screen coordinates for SwiftUI overlay.
    struct TrackScreenLabel: Identifiable {
        let id: String  // trackID
        let screenX: Float
        let screenY: Float
        let classLabel: String
        let isSelected: Bool
        /// User-assigned label (set post-projection by AppState). Empty when unset.
        var userLabel: String = ""
    }

    /// Project all visible track positions to screen coordinates for label overlay.
    func projectTrackLabels(viewSize: CGSize) -> [TrackScreenLabel] {
        guard let tracks = _lastTracks, !tracks.isEmpty else { return [] }

        let mvp = camera.projectionMatrix * camera.viewMatrix * streamModel
        let halfWidth = Float(viewSize.width) * 0.5
        let halfHeight = Float(viewSize.height) * 0.5

        var labels: [TrackScreenLabel] = []

        for track in tracks {
            // Skip hidden (filtered-out) tracks
            if hiddenTrackIDs.contains(track.trackID) { continue }
            // Only label confirmed/tentative tracks
            if track.state == .deleted || track.state == .unknown { continue }

            // Project position above the bounding box top
            let worldPos = simd_float4(track.x, track.y, track.z + track.bboxHeight, 1.0)
            let clip = mvp * worldPos
            guard clip.w > 0 else { continue }

            let ndcX = clip.x / clip.w
            let ndcY = clip.y / clip.w

            // Skip tracks outside view frustum (with margin)
            guard abs(ndcX) < 1.2 && abs(ndcY) < 1.2 else { continue }

            // NDC to screen — SwiftUI uses top-down Y, Metal uses bottom-up
            let screenX = (ndcX + 1.0) * halfWidth
            let screenY = (1.0 - ndcY) * halfHeight

            labels.append(
                TrackScreenLabel(
                    id: track.trackID, screenX: screenX, screenY: screenY,
                    classLabel: track.displayClassLabel,
                    isSelected: selectedTrackID == track.trackID))
        }

        return labels
    }

    /// Handle keyboard input for camera control.
    /// Returns true if the key was handled.
    func handleKeyDown(keyCode: UInt16, modifiers: NSEvent.ModifierFlags) -> Bool {
        guard !isPlanLocked else { return false }
        // A twentieth of the distance to the target, at least 2 m: the same
        // feel near a site and over the whole city.
        let moveStep = max(2, length(camera.position - camera.target) * 0.05)
        if [123, 124, 125, 126, 24, 27].contains(keyCode) { cancelFlight() }
        let right = normalize(cross(camera.up, camera.position - camera.target))
        let forward = normalize(camera.target - camera.position)

        switch keyCode {
        case 15:  // R - Reset camera
            resetCamera()
            return true
        case 123:  // Left arrow - pan left
            let offset = right * moveStep
            camera.position += offset
            camera.target += offset
            return true
        case 124:  // Right arrow - pan right
            let offset = right * -moveStep
            camera.position += offset
            camera.target += offset
            return true
        case 125:  // Down arrow - pan backward
            let offset = forward * -moveStep
            camera.position += offset
            camera.target += offset
            return true
        case 126:  // Up arrow - pan forward
            let offset = forward * moveStep
            camera.position += offset
            camera.target += offset
            return true
        case 24:  // + (equals key) - zoom in
            handleZoom(delta: 1.0)
            return true
        case 27:  // - (minus key) - zoom out
            handleZoom(delta: -1.0)
            return true
        default: return false
        }
    }
}

// MARK: - Camera

/// Who has taken the main view's camera from the operator's own orbit, pan
/// and zoom (`MetalRenderer.holdCamera`): one at a time.
enum CameraHolder: Equatable, Sendable {
    /// The street painter's top-down plan view.
    case plan
    /// The camera pane's orbit, from Play until Stop.
    case orbit
    /// The camera pane's free flight and Fly to.
    case fly
    /// The road review's driving view, from Drive until Overhead.
    case drive
}

struct Camera: Equatable {
    /// How the camera projects.
    ///
    /// Annotation selection needs orthographic: under perspective the same
    /// screen outline covers a wider world volume the further away it is, so
    /// a lasso would quietly take in more of the scene at distance than the
    /// operator drew. Orthographic keeps "inside this outline" meaning one
    /// fixed world volume at every depth.
    enum Projection: Equatable {
        case perspective
        /// Half-height of the view volume in metres; width follows the aspect.
        case orthographic(halfHeight: Float)
    }

    var position: simd_float3 = simd_float3(0, -30, 20)
    var target: simd_float3 = simd_float3(0, 10, 0)
    var up: simd_float3 = simd_float3(0, 0, 1)

    var fov: Float = 60.0  // degrees
    var aspectRatio: Float = 1.0
    /// The clip planes an orthographic view uses. A perspective view sets
    /// its own from how far the eye is from what it looks at (`clipPlanes`),
    /// so a 12 km view of the city and a 5 m view of a kerb share one
    /// renderer.
    var nearPlane: Float = 0.1
    var farPlane: Float = 500.0

    var projection: Projection = .perspective

    /// The furthest the eye may stand from its target: the whole city.
    static let maxDistance: Float = 60_000
    static let minDistance: Float = 1

    /// Depth runs reversed: the near plane is 1 and the far plane 0, cleared
    /// to 0 and tested with `.greater`, so a Float32 depth buffer keeps its
    /// precision across the whole range rather than spending it near the eye.
    static let ndcNear: Float = 1
    static let ndcFar: Float = 0
    static let clearDepth: Double = 0

    var viewMatrix: simd_float4x4 { simd_float4x4(lookAt: target, from: position, up: up) }

    /// The clip planes in use: dynamic for perspective, the stored ones for
    /// orthographic.
    var clipPlanes: (near: Float, far: Float) {
        switch projection {
        case .perspective:
            let d = simd_length(position - target)
            let distance = d.isFinite ? d : 30
            let near = min(max(distance * 0.002, 0.02), 20)
            let far = max(600, distance * 40 + 3_000)
            return (near, far)
        case .orthographic: return (nearPlane, farPlane)
        }
    }

    var projectionMatrix: simd_float4x4 {
        let planes = clipPlanes
        switch projection {
        case .perspective:
            return simd_float4x4(
                perspectiveFov: fov * .pi / 180, aspectRatio: aspectRatio, near: planes.near,
                far: planes.far)
        case .orthographic(let halfHeight):
            let h = max(halfHeight, 0.01)
            let w = h * max(aspectRatio, 0.01)
            return simd_float4x4(
                orthographicWidth: w * 2, height: h * 2, near: planes.near, far: planes.far)
        }
    }

    /// Places the camera for one of the annotation selection views, looking at
    /// `centre` down the standard axis with the matching screen-up direction.
    /// The distance only has to clear the near plane: an orthographic view's
    /// scale comes from `halfHeight`, not from how far back the eye sits.
    mutating func setOrthoView(
        _ standard: OrthoViewBasis.Standard, centre: simd_float3, halfHeight: Float,
        distance: Float = 200
    ) {
        let basis = OrthoViewBasis(standard, origin: centre)
        target = centre
        // forward points away from the viewer, so the eye sits back along it.
        position = centre - basis.forward * distance
        up = basis.up
        projection = .orthographic(halfHeight: halfHeight)
        // Symmetric about the target so nothing in the slab is clipped away
        // by the near plane on one side or the far plane on the other.
        nearPlane = 0.01
        farPlane = distance * 2
    }
}

// MARK: - Matrix Extensions

extension simd_float4x4 {
    init(translation t: simd_float3) {
        self.init(
            columns: (
                simd_float4(1, 0, 0, 0), simd_float4(0, 1, 0, 0), simd_float4(0, 0, 1, 0),
                simd_float4(t.x, t.y, t.z, 1)
            ))
    }

    init(rotationZ angle: Float) {
        let c = cos(angle)
        let s = sin(angle)
        self.init(
            columns: (
                simd_float4(c, s, 0, 0), simd_float4(-s, c, 0, 0), simd_float4(0, 0, 1, 0),
                simd_float4(0, 0, 0, 1)
            ))
    }

    init(lookAt target: simd_float3, from eye: simd_float3, up: simd_float3) {
        let z = normalize(eye - target)
        let x = normalize(cross(up, z))
        let y = cross(z, x)

        self.init(
            columns: (
                simd_float4(x.x, y.x, z.x, 0), simd_float4(x.y, y.y, z.y, 0),
                simd_float4(x.z, y.z, z.z, 0),
                simd_float4(-dot(x, eye), -dot(y, eye), -dot(z, eye), 1)
            ))
    }

    /// Right-handed orthographic projection with reversed depth, matching
    /// the perspective initialiser: the near plane maps to 1, the far to 0.
    init(orthographicWidth width: Float, height: Float, near: Float, far: Float) {
        let x = 2 / width
        let y = 2 / height
        let z = 1 / (far - near)

        self.init(
            columns: (
                simd_float4(x, 0, 0, 0), simd_float4(0, y, 0, 0), simd_float4(0, 0, z, 0),
                simd_float4(0, 0, far * z, 1)
            ))
    }

    /// Right-handed perspective projection with reversed depth: a point on
    /// the near plane has depth 1, one on the far plane 0.
    init(perspectiveFov fovRadians: Float, aspectRatio: Float, near: Float, far: Float) {
        let y = 1 / tan(fovRadians * 0.5)
        let x = y / aspectRatio
        let z = near / (far - near)

        self.init(
            columns: (
                simd_float4(x, 0, 0, 0), simd_float4(0, y, 0, 0), simd_float4(0, 0, z, -1),
                simd_float4(0, 0, far * z, 0)
            ))
    }
}
