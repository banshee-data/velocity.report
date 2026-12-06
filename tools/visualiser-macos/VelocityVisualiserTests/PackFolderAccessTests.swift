//
//  PackFolderAccessTests.swift
//  VelocityVisualiserTests
//
//  The sandbox itself cannot be exercised from a unit test: a security-scoped
//  bookmark needs the entitlement and a real operator grant. What can be
//  tested is everything around it — which folder covers which pack, when the
//  operator is asked, what is remembered, and that access is held for the
//  session and released after it. The bookmark is replaced by a plain path
//  behind FolderBookmarking, so these tests fail on the logic and never on
//  the machine they run on.
//

import Combine
import Foundation
import Testing
import simd

@testable import VelocityVisualiser

private struct Unresolvable: Error {}

/// Bookmarks that are just the folder's path, with the failure modes a real
/// bookmark has: it can stop resolving, go stale, or be refused access.
private final class PathBookmarking: FolderBookmarking {
    var unresolvable: Set<String> = []
    var stale: Set<String> = []
    var refuseAccess = false
    private(set) var started: [String] = []
    private(set) var stopped: [String] = []

    func makeBookmark(for folder: URL) throws -> Data { Data(folder.path.utf8) }

    func resolve(_ bookmark: Data) throws -> (url: URL, isStale: Bool) {
        let path = String(decoding: bookmark, as: UTF8.self)
        if unresolvable.contains(path) { throw Unresolvable() }
        return (URL(fileURLWithPath: path), stale.contains(path))
    }

    func startAccess(_ url: URL) -> Bool {
        guard !refuseAccess else { return false }
        started.append(url.path)
        return true
    }

    func stopAccess(_ url: URL) { stopped.append(url.path) }
}

private final class MemoryStorage: FolderBookmarkStorage {
    var bookmarks: [Data] = []
    private(set) var saveCount = 0

    func load() -> [Data] { bookmarks }
    func save(_ bookmarks: [Data]) {
        self.bookmarks = bookmarks
        saveCount += 1
    }
}

private func makeAccess() -> (PackFolderAccess, PathBookmarking, MemoryStorage) {
    let bookmarking = PathBookmarking()
    let storage = MemoryStorage()
    return (PackFolderAccess(bookmarking: bookmarking, storage: storage), bookmarking, storage)
}

struct PackFolderContainmentTests {
    private let packs = URL(fileURLWithPath: "/data/lidar/annotation-packs")

    @Test func aPackBeneathTheFolderIsContained() {
        let pack = packs.appendingPathComponent("run-1-20260920")
        #expect(PackFolderAccess.folder(packs, contains: pack))
    }

    @Test func theFolderContainsItself() {
        #expect(PackFolderAccess.folder(packs, contains: packs))
    }

    /// The reason containment is by path component and not string prefix.
    @Test func aSiblingSharingTheFoldersNameAsAPrefixIsNotContained() {
        let sibling = URL(fileURLWithPath: "/data/lidar/annotation-packs-old/run-1")
        #expect(!PackFolderAccess.folder(packs, contains: sibling))
    }

    @Test func theFoldersParentIsNotContained() {
        #expect(!PackFolderAccess.folder(packs, contains: packs.deletingLastPathComponent()))
    }

    @Test func dotDotSegmentsCannotClimbOutOfTheFolder() {
        let escaping = URL(fileURLWithPath: "/data/lidar/annotation-packs/../secrets/run-1")
        #expect(!PackFolderAccess.folder(packs, contains: escaping))
    }

    /// The server reports canonical paths; the operator may have granted the
    /// folder through a symlink. Both sides are resolved before comparing.
    @Test func aPackReachedThroughASymlinkedFolderIsContained() throws {
        let base = try FileManager.default.url(
            for: .itemReplacementDirectory, in: .userDomainMask,
            appropriateFor: FileManager.default.temporaryDirectory, create: true)
        let real = base.appendingPathComponent("real-packs")
        try FileManager.default.createDirectory(
            at: real.appendingPathComponent("run-1"), withIntermediateDirectories: true)
        let link = base.appendingPathComponent("linked-packs")
        try FileManager.default.createSymbolicLink(at: link, withDestinationURL: real)

        #expect(PackFolderAccess.folder(link, contains: real.appendingPathComponent("run-1")))
        #expect(PackFolderAccess.folder(real, contains: link.appendingPathComponent("run-1")))
    }
}

struct PackFolderAccessTests {
    private let packs = URL(fileURLWithPath: "/data/lidar/annotation-packs")
    private var pack: URL { packs.appendingPathComponent("run-1-20260920") }

    @Test func nothingRememberedMeansNoGrant() {
        let (access, bookmarking, _) = makeAccess()

        #expect(access.beginAccess(for: pack) == nil)
        #expect(bookmarking.started.isEmpty)
    }

    @Test func aRememberedFolderGrantsAccessToAPackInsideIt() throws {
        let (access, bookmarking, _) = makeAccess()
        try access.remember(packs)

        let grant = access.beginAccess(for: pack)

        #expect(grant?.folder.path == packs.path)
        #expect(bookmarking.started == [packs.path])
    }

    @Test func aRememberedFolderDoesNotGrantAPackOutsideIt() throws {
        let (access, bookmarking, _) = makeAccess()
        try access.remember(packs)

        let elsewhere = URL(fileURLWithPath: "/Volumes/lidar/annotation-packs/run-9")

        #expect(access.beginAccess(for: elsewhere) == nil)
        #expect(
            bookmarking.started.isEmpty,
            "access must not be started on a folder that does not cover the pack")
    }

    /// Packs will not always live under one root.
    @Test func anyOfSeveralRememberedFoldersCanGrant() throws {
        let (access, bookmarking, storage) = makeAccess()
        let volume = URL(fileURLWithPath: "/Volumes/lidar/annotation-packs")
        try access.remember(packs)
        try access.remember(volume)

        let grant = access.beginAccess(for: volume.appendingPathComponent("run-9"))

        #expect(storage.bookmarks.count == 2)
        #expect(grant?.folder.path == volume.path)
        #expect(bookmarking.started == [volume.path])
    }

    @Test func rememberingAFolderAlreadyCoveredAddsNothing() throws {
        let (access, _, storage) = makeAccess()
        try access.remember(packs)
        try access.remember(packs)
        try access.remember(packs.appendingPathComponent("nested"))

        #expect(storage.bookmarks.count == 1)
    }

    @Test func endingAGrantStopsAccessExactlyOnce() throws {
        let (access, bookmarking, _) = makeAccess()
        try access.remember(packs)
        let grant = try #require(access.beginAccess(for: pack))

        grant.end()
        grant.end()

        #expect(bookmarking.stopped == [packs.path], "start and stop must balance")
    }

    /// The folder was deleted or its volume is gone. Keeping the bookmark
    /// would fail the same way on every later launch.
    @Test func aBookmarkThatNoLongerResolvesIsForgotten() throws {
        let (access, bookmarking, storage) = makeAccess()
        let gone = URL(fileURLWithPath: "/Volumes/unplugged/packs")
        try access.remember(gone)
        try access.remember(packs)
        bookmarking.unresolvable = [gone.path]

        let grant = access.beginAccess(for: pack)

        #expect(grant != nil, "one dead bookmark must not block a live one")
        #expect(storage.bookmarks == [Data(packs.path.utf8)])
    }

    @Test func aStaleBookmarkIsRefreshedAndStillGrants() throws {
        let (access, bookmarking, storage) = makeAccess()
        try access.remember(packs)
        let savesBefore = storage.saveCount
        bookmarking.stale = [packs.path]

        let grant = access.beginAccess(for: pack)

        #expect(grant != nil)
        #expect(storage.saveCount == savesBefore + 1, "the refreshed bookmark must be written back")
    }

    @Test func beingRefusedAccessIsNotAGrant() throws {
        let (access, bookmarking, _) = makeAccess()
        try access.remember(packs)
        bookmarking.refuseAccess = true

        #expect(access.beginAccess(for: pack) == nil)
    }

    @Test func resolvingWithoutChangeDoesNotRewriteStorage() throws {
        let (access, _, storage) = makeAccess()
        try access.remember(packs)
        let savesBefore = storage.saveCount

        _ = access.beginAccess(for: pack)

        #expect(storage.saveCount == savesBefore)
    }
}

/// The route the operator actually takes: generate a pack, have it open.
@MainActor struct GeneratedPackOpeningTests {
    /// Counts and answers the "which folder?" question in place of a panel.
    private final class Asker {
        var answer: URL?
        private(set) var askedAbout: [URL] = []
        func ask(_ suggested: URL) -> URL? {
            askedAbout.append(suggested)
            return answer
        }
    }

    private func makeController(
        answer: URL?
    ) -> (AnnotationController, Asker, PathBookmarking, MemoryStorage) {
        let (access, bookmarking, storage) = makeAccess()
        let asker = Asker()
        asker.answer = answer
        let controller = AnnotationController(folderAccess: access, askForFolder: asker.ask)
        return (controller, asker, bookmarking, storage)
    }

    @Test func theFirstGeneratedPackAsksOnceThenOpensAndRemembers() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let folder = pack.deletingLastPathComponent()
        let (controller, asker, bookmarking, storage) = makeController(answer: folder)

        await controller.openGeneratedPack(at: pack)

        #expect(controller.session != nil)
        #expect(controller.lastError == nil)
        #expect(
            asker.askedAbout.map(\.path) == [folder.path], "the panel opens on the pack's folder")
        #expect(storage.bookmarks.count == 1)
        #expect(bookmarking.started.count == 1, "access is held for the session, for saves")
        #expect(bookmarking.stopped.isEmpty)
    }

    @Test func aWaitingGrantDoesNotBlockAnotherAnnotationWindow() async throws {
        let firstPack = try PackFixture.write()
        let secondPack = try PackFixture.write()
        defer {
            removePack(firstPack)
            removePack(secondPack)
        }
        let (access, _, _) = makeAccess()
        let (requests, requestAnchor) = AsyncStream<CheckedContinuation<URL?, Never>>.makeStream()
        let first = AnnotationController(
            folderAccess: access,
            askForFolder: { _ in await withCheckedContinuation { requestAnchor.yield($0) } })
        let second = AnnotationController()
        let waiting = Task { await first.openGeneratedPack(at: firstPack) }
        var iterator = requests.makeAsyncIterator()
        let request = try #require(await iterator.next())
        #expect(first.isOpening)

        await second.openPack(at: secondPack)
        #expect(second.packName == secondPack.lastPathComponent)
        #expect(first.session == nil)
        first.close()
        request.resume(returning: firstPack.deletingLastPathComponent())
        await waiting.value
        #expect(first.session == nil)
        #expect(!first.isOpening)
        #expect(second.packName == secondPack.lastPathComponent)
    }

    @Test func undoDuringReplacementKeepsTheEditedSessionAndItsGrant() async throws {
        let first = try PackFixture.writeLabellable()
        let replacement = try PackFixture.write()
        defer {
            removePack(first)
            removePack(replacement)
        }
        let proposals = ProposalLayerStore(pack: try AnnotationPack.open(directory: first))
        try proposals.save([], algorithm: "cluster_chain")
        try proposals.save([], algorithm: "persistent_voxels")

        let firstFolder = first.deletingLastPathComponent()
        let replacementFolder = replacement.deletingLastPathComponent()
        let (access, bookmarking, _) = makeAccess()
        try access.remember(firstFolder)
        let (requests, requestAnchor) = AsyncStream<CheckedContinuation<URL?, Never>>.makeStream()
        let controller = AnnotationController(
            folderAccess: access,
            askForFolder: { _ in await withCheckedContinuation { requestAnchor.yield($0) } })
        defer { controller.close() }

        await controller.openGeneratedPack(at: first)
        let opened = try #require(controller.session)
        opened.operatorName = "dd"
        _ = opened.createObject(objectClass: "car")
        let lasso = SelectionPolygon(rectFrom: simd_float2(0, 0), to: simd_float2(3, 3))
        try #require(opened.select(polygon: lasso, mode: .replace))
        try #require(opened.save())
        #expect(opened.canonicalSelection == [0, 1, 2])
        #expect(opened.navigationGuard() == nil)

        let waiting = Task { await controller.openGeneratedPack(at: replacement) }
        var iterator = requests.makeAsyncIterator()
        let request = try #require(await iterator.next())
        #expect(controller.isOpening)
        opened.undo()
        #expect(opened.canonicalSelection.isEmpty)
        #expect(opened.navigationGuard() != nil)
        request.resume(returning: replacementFolder)
        await waiting.value

        #expect(controller.session === opened)
        #expect(!controller.isOpening)
        #expect(opened.canonicalSelection.isEmpty)
        #expect(opened.navigationGuard() != nil)
        #expect(opened.lastError?.contains(replacement.lastPathComponent) == true)
        #expect(bookmarking.started == [firstFolder.path, replacementFolder.path])
        #expect(bookmarking.stopped == [replacementFolder.path])
    }

    @Test func aCleanSessionCanBeReplacedWhileItsProposalSearchIsRunning() async throws {
        let directory = try PackFixture.writeLabellable()
        defer { removePack(directory) }
        let pack = try AnnotationPack.open(directory: directory)
        let session = try AnnotationSession(pack: pack)
        var hasChecked = false
        let progress = session.$proposalProgress.sink { next in
            // The publisher announces each value before storing it. Wait
            // for a progress update after the search has started.
            guard next != nil, session.proposalProgress != nil, !hasChecked else { return }
            hasChecked = true
            #expect(session.navigationGuard() == .propagating)
            #expect(session.navigationGuard(includingProposalGeneration: false) == nil)
            session.endProposalGeneration()
        }
        defer { progress.cancel() }

        await session.proposeObjects()
        #expect(hasChecked)
        #expect(session.proposalProgress == nil)
        #expect(try ProposalLayerStore(pack: pack).layerFiles().isEmpty)
    }

    @Test func aLaterPackInARememberedFolderOpensWithoutAsking() async throws {
        let first = try PackFixture.write()
        defer { removePack(first) }
        let (controller, asker, _, _) = makeController(answer: first.deletingLastPathComponent())
        await controller.openGeneratedPack(at: first)

        let second = try PackFixture.write(in: first.deletingLastPathComponent())
        await controller.openGeneratedPack(at: second)

        #expect(controller.packName == second.lastPathComponent)
        #expect(
            asker.askedAbout.count == 1, "the operator is asked once per folder, not once per pack")
    }

    @Test func replacingTheSessionReleasesThePreviousGrant() async throws {
        let first = try PackFixture.write()
        defer { removePack(first) }
        let (controller, _, bookmarking, _) = makeController(
            answer: first.deletingLastPathComponent())
        await controller.openGeneratedPack(at: first)

        await controller.openGeneratedPack(
            at: try PackFixture.write(in: first.deletingLastPathComponent()))

        #expect(bookmarking.started.count == 2)
        #expect(bookmarking.stopped.count == 1)
    }

    @Test func closingReleasesTheGrant() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let (controller, _, bookmarking, _) = makeController(
            answer: pack.deletingLastPathComponent())
        await controller.openGeneratedPack(at: pack)

        controller.close()

        #expect(controller.session == nil)
        #expect(bookmarking.stopped.count == bookmarking.started.count)
    }

    @Test func decliningToGrantLeavesAnExplanationAndNoSession() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let (controller, _, bookmarking, storage) = makeController(answer: nil)

        await controller.openGeneratedPack(at: pack)

        #expect(controller.session == nil)
        #expect(
            controller.lastError?.contains(pack.path) == true,
            "the operator needs to know where the pack went")
        #expect(storage.bookmarks.isEmpty)
        #expect(bookmarking.started.isEmpty)
    }

    @Test func grantingAFolderThatDoesNotHoldThePackIsRefused() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let unrelated = URL(fileURLWithPath: "/Volumes/lidar/somewhere-else")
        let (controller, _, _, storage) = makeController(answer: unrelated)

        await controller.openGeneratedPack(at: pack)

        #expect(controller.session == nil)
        #expect(controller.lastError?.contains("does not contain") == true)
        #expect(storage.bookmarks.isEmpty, "a folder that does not help must not be remembered")
    }

    @Test func aPackThatFailsToOpenDoesNotKeepItsGrant() async throws {
        let broken = try PackFixture.write { files in files["manifest.json"] = Data("{".utf8) }
        defer { removePack(broken) }
        let (controller, _, bookmarking, _) = makeController(
            answer: broken.deletingLastPathComponent())

        await controller.openGeneratedPack(at: broken)

        #expect(controller.session == nil)
        #expect(controller.lastError != nil)
        #expect(bookmarking.stopped.count == bookmarking.started.count)
    }

    @Test func aBrokenReplacementKeepsTheOpenSessionAndItsGrant() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let folder = pack.deletingLastPathComponent()
        let broken = try PackFixture.write(in: folder) { files in
            files["manifest.json"] = Data("{".utf8)
        }
        let (controller, _, bookmarking, _) = makeController(answer: folder)
        await controller.openGeneratedPack(at: pack)
        let opened = try #require(controller.session)

        await controller.openGeneratedPack(at: broken)

        #expect(controller.session === opened)
        #expect(opened.lastError?.contains(broken.lastPathComponent) == true)
        #expect(!controller.isOpening)
        #expect(bookmarking.started.count == 2)
        #expect(bookmarking.stopped.count == 1, "only the failed replacement releases its grant")
    }

    /// A pack that cannot be opened while another is open is reported in the
    /// open window, where the operator is looking, and that pack stays open.
    @Test func decliningWhileAPackIsOpenKeepsItAndSaysWhyInTheWindow() async throws {
        let open = try PackFixture.write()
        let generated = try PackFixture.write()
        defer {
            removePack(open)
            removePack(generated)
        }
        let (controller, _, bookmarking, storage) = makeController(answer: nil)
        await controller.openPack(at: open)

        await controller.openGeneratedPack(at: generated)

        #expect(controller.packName == open.lastPathComponent)
        #expect(controller.session?.lastError?.contains(generated.path) == true)
        #expect(controller.lastError == nil, "said in the open window, where it is seen")
        #expect(storage.bookmarks.isEmpty)
        #expect(bookmarking.started.isEmpty)
    }

    /// An operator-chosen pack needs no folder grant: the panel is the grant.
    @Test func anOperatorChosenPackNeitherAsksNorStartsAccess() async throws {
        let pack = try PackFixture.write()
        defer { removePack(pack) }
        let (controller, asker, bookmarking, _) = makeController(answer: nil)

        await controller.openPack(at: pack)

        #expect(controller.session != nil)
        #expect(asker.askedAbout.isEmpty)
        #expect(bookmarking.started.isEmpty)
    }
}

/// A version 2 pack saves into a label set beside it, in a folder a grant on
/// the pack alone does not reach. The window asks for that folder when the
/// pack opens, and opens read only, saying why, if it is not given.
@MainActor struct LabelFolderAccessTests {
    private final class Asker {
        var answer: URL?
        private(set) var askedAbout: [URL] = []
        func ask(_ suggested: URL) -> URL? {
            askedAbout.append(suggested)
            return answer
        }
    }

    /// A version 2 pack in a folder the app cannot write.
    private func lockedPack() throws -> (pack: URL, folder: URL) {
        let pack = try SyntheticPack.write([SyntheticPack.car(at: .zero)])
        let folder = pack.deletingLastPathComponent()
        try FileManager.default.setAttributes([.posixPermissions: 0o555], ofItemAtPath: folder.path)
        return (pack, folder)
    }

    private func unlock(_ folder: URL) {
        try? FileManager.default.setAttributes(
            [.posixPermissions: 0o755], ofItemAtPath: folder.path)
        try? FileManager.default.removeItem(at: folder)
    }

    @Test func aWritableFolderNeedsNoQuestion() async throws {
        let pack = try SyntheticPack.write([SyntheticPack.car(at: .zero)])
        defer { removePack(pack) }
        let asker = Asker()
        let (access, _, _) = makeAccess()
        let controller = AnnotationController(
            folderAccess: access, askForFolder: { _ in nil }, askForLabelFolder: asker.ask)
        await controller.openPack(at: pack)
        #expect(controller.session?.readOnlyReason == nil)
        #expect(asker.askedAbout.isEmpty)
    }

    @Test func refusingTheFolderOpensReadOnlyAndSaysWhy() async throws {
        let (pack, folder) = try lockedPack()
        defer { unlock(folder) }
        let asker = Asker()
        let (access, _, storage) = makeAccess()
        let controller = AnnotationController(
            folderAccess: access, askForFolder: { _ in nil }, askForLabelFolder: asker.ask)
        await controller.openPack(at: pack)

        let session = try #require(controller.session)
        #expect(asker.askedAbout.map(\.path) == [folder.path], "asked for the pack's parent")
        #expect(session.readOnlyReason?.contains("\(folder.path)/synthetic-capture") == true)
        #expect(storage.bookmarks.isEmpty)
        session.operatorName = "dd"
        _ = session.createObject(objectClass: "car")
        #expect(
            session.select(
                polygon: SelectionPolygon(rectFrom: SIMD2(-1, -1), to: SIMD2(2, 2)), mode: .replace)
        )
        #expect(!session.save())
        #expect(session.lastError?.contains("Not saved") == true)
    }

    @Test func grantingTheFolderIsRememberedAndHeldForTheSession() async throws {
        let (pack, folder) = try lockedPack()
        defer { unlock(folder) }
        let asker = Asker()
        asker.answer = folder
        let (access, bookmarking, storage) = makeAccess()
        let controller = AnnotationController(
            folderAccess: access, askForFolder: { _ in nil }, askForLabelFolder: asker.ask)
        await controller.openPack(at: pack)

        #expect(controller.session?.readOnlyReason == nil)
        #expect(storage.bookmarks.count == 1)
        #expect(bookmarking.started == [folder.path])
        controller.close()
        #expect(bookmarking.stopped == [folder.path])

        // Opened again, the remembered folder is used without asking.
        await controller.openPack(at: pack)
        #expect(asker.askedAbout.count == 1)
        #expect(controller.session?.readOnlyReason == nil)
    }
}
