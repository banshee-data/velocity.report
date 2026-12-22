//! Run native Gerardus registration offline, without opening a mutable store.
//! The companion Python driver verifies the inputs and sends one request on stdin.
use gerardus::{
    aerial::{AerialStore, Ground},
    align, cell,
    graph::Pose,
    pb, pose, register,
    slam::{
        anchors::{Anchors, End},
        handover, icp,
        manifest::Export,
    },
};
use nalgebra::{Quaternion, UnitQuaternion, Vector3};
use prost::Message;
use serde_json::{json, Value};
use std::{collections::HashMap, fs, io, path::Path};

fn path(v: &Value) -> &Path {
    Path::new(v.as_str().expect("missing path"))
}
fn number(v: &Value) -> f64 {
    v.as_f64().expect("missing parameter")
}

fn aerial(
    req: &Value,
    cloud: &[[f32; 3]],
    initial: Option<Pose>,
    arm: &Value,
) -> (Option<Pose>, Value) {
    let bundle = path(&req["bundle"]);
    let token = req["token"].as_str().unwrap();
    let (latitude_deg, longitude_deg) = cell::centre(cell::parse(token).unwrap());
    let frame = pb::SiteFrame {
        frame_id: format!("site/{token}"),
        origin: Some(pb::GeodeticPosition {
            latitude_deg,
            longitude_deg,
            ..Default::default()
        }),
        ..Default::default()
    };
    let ground = Ground::load(bundle).unwrap();
    let start = match initial {
        Some(Pose { r, t }) => pb::SensorPose {
            site_frame_id: frame.frame_id.clone(),
            sensor_frame_id: "sensor/hesai-pandar40p".into(),
            translation_m: Some(pb::Vector3 {
                x: t.x,
                y: t.y,
                z: t.z,
            }),
            rotation: Some(pose::mat_to_quat(&std::array::from_fn(|i| {
                std::array::from_fn(|j| r[(i, j)])
            }))),
            ..Default::default()
        },
        None => pose::from_hint(
            &frame,
            &ground,
            "hesai-pandar40p",
            &pb::PoseHint {
                position: Some(pb::GeodeticPosition {
                    latitude_deg: number(&req["ll"][1]),
                    longitude_deg: number(&req["ll"][0]),
                    ..Default::default()
                }),
                ..Default::default()
            },
            number(&req["epoch"]),
        )
        .unwrap(),
    };
    let mut params = register::Params::new(&align::default_options())
        .unwrap()
        .for_kind(pb::ScanKind::Accumulated as i32);
    if let Some(range) = arm["range"].as_f64() {
        params.max_range_m = range;
    }
    params.scan_voxel_m = number(&arm["scan"]);
    params.reference_voxel_m = number(&arm["reference"]);
    params.search_radius_m = number(&arm["radius"]);
    params.max_correspondence_m = number(&arm["gate"]);
    params.validate_work().unwrap();
    let t = start.translation_m.unwrap();
    // Match the 25 m reference cache in Gerardus align::Engine.
    let centre = [t.x, t.y].map(|v| (v / 25.).round() * 25.);
    let store = AerialStore::open(bundle).unwrap();
    let cols = store
        .read(store.prefix_for(params.reference_voxel_m))
        .unwrap();
    let reference = register::Reference::build(
        &cols,
        ground,
        centre,
        params.reference_radius_m() + 25.,
        params.reference_voxel_m,
    )
    .unwrap();
    let block = pb::PointBlock {
        x: cloud.iter().map(|v| v[0]).collect(),
        y: cloud.iter().map(|v| v[1]).collect(),
        z: cloud.iter().map(|v| v[2]).collect(),
        ..Default::default()
    };
    let scan = register::prepare_scan(&block, &params).unwrap();
    let out = register::register(
        &reference,
        &scan,
        &start,
        &frame,
        &params,
        &|_, _, _| {},
        &mut |_| {},
    );
    let best = out
        .hypotheses
        .first()
        .and_then(|v| v.pose.as_ref())
        .map(|p| {
            let (r, t) = register::to_matrices(p);
            Pose { r, t }
        });
    let gates: Vec<_> = out
        .gates
        .iter()
        .map(|g| json!([g.name, g.value, g.threshold, g.passed]))
        .collect();
    let report = json!({"candidate":out.candidate,"reason":out.failure_reason,"gates":gates,"origin":[latitude_deg,longitude_deg],
        "best":best.map(|p|json!({"xyz":p.t.as_slice(),"yaw":p.r[(1,0)].atan2(p.r[(0,0)]).to_degrees()}))});
    (best.filter(|_| out.candidate), report)
}

fn read_pose(s: &Value) -> Pose {
    let q = &s["q_wxyz"];
    let r = UnitQuaternion::new_normalize(Quaternion::new(
        number(&q[0]),
        number(&q[1]),
        number(&q[2]),
        number(&q[3]),
    ));
    Pose {
        r: r.to_rotation_matrix().into_inner(),
        t: Vector3::from_fn(|i, _| number(&s["p_m"][i])),
    }
}

fn parked(req: &Value) {
    let anchors: Anchors = if let Some(bytes) = req["manual"].as_array() {
        let data: Vec<u8> = bytes.iter().map(|b| b.as_u64().unwrap() as u8).collect();
        let record = pb::RegistrationRecord::decode(&data[..]).unwrap();
        assert_eq!(record.state, pb::RegistrationState::ManuallyPlaced as i32);
        gerardus::slam::anchors::build(Some(&record), None).unwrap()
    } else {
        serde_json::from_slice(&fs::read(path(&req["anchors"])).unwrap()).unwrap()
    };
    let end = if req["end"] == "start" {
        End::Start
    } else {
        End::End
    };
    let anchor = anchors.get(end).unwrap();
    assert_eq!(anchor.scan_id, req["scan_id"]);
    assert_eq!(anchor.l16_token, req["token"]);
    let ap = anchor.pose();
    let block = pb::PointBlock::decode(&fs::read(path(&req["blob"])).unwrap()[..]).unwrap();
    let points: Vec<_> = (0..block.x.len())
        .map(|i| {
            let w =
                ap.r * Vector3::new(block.x[i] as f64, block.y[i] as f64, block.z[i] as f64) + ap.t;
            [w.x as f32, w.y as f32, w.z as f32]
        })
        .collect();
    let ground = handover::ground_about(&points, &ap.t).unwrap();
    let site = icp::Cloud::build(points);
    if req["accumulated"].is_string() {
        let cloud = load_cloud(path(&req["accumulated"])).unwrap();
        return check(
            req,
            &anchors,
            anchor,
            &site,
            &cloud,
            ground,
            "archived",
            0,
            &handover::Params::default(),
        );
    }
    let odom: Value = serde_json::from_slice(&fs::read(path(&req["poses"])).unwrap()).unwrap();
    let poses: HashMap<_, _> = odom["samples"]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| (s["frame"].as_u64().unwrap() as u32, read_pose(s)))
        .collect();
    let export = Export::open(path(&req["export"])).unwrap();
    let (a, b) = (number(&req["interval"][0]), number(&req["interval"][1]));
    let mut rots = Vec::new();
    export
        .for_each_rotation(a, b, |r| {
            if poses.contains_key(&r.frame) {
                rots.push(r)
            }
            Ok(())
        })
        .unwrap();
    let node = poses[&if end == End::Start {
        rots.first()
    } else {
        rots.last()
    }
    .unwrap()
    .frame];
    let stride =
        ((b - a) * export.manifest.time.rotation_hz / number(&req["rotations"])).ceil() as usize;
    let rots: Vec<_> = rots.into_iter().step_by(stride).collect();
    let selected: Vec<_> = rots.iter().map(|r| poses[&r.frame]).collect();
    for (name, arm) in req["arms"].as_object().unwrap() {
        let p = handover::Params {
            voxel_m: number(&arm["voxel"]),
            yaw_step_deg: number(&arm["yaw"]),
            search_xy_m: number(&arm["radius"]),
            search_step_m: number(&arm["step"]),
            candidates: arm["candidates"].as_u64().unwrap() as usize,
            ..Default::default()
        };
        let cloud = handover::accumulate(&rots, &selected, &node, &p);
        check(
            req,
            &anchors,
            anchor,
            &site,
            &cloud,
            ground,
            name,
            rots.len(),
            &p,
        );
    }
}

fn check(
    req: &Value,
    anchors: &Anchors,
    anchor: &gerardus::slam::anchors::Anchor,
    site: &icp::Cloud,
    cloud: &[[f32; 3]],
    ground: [f64; 3],
    name: &str,
    count: usize,
    p: &handover::Params,
) {
    let ap = anchor.pose();
    let (m, c) = anchor.site_frame().transform_from(&anchors.frame());
    let floor = handover::ground_about(&cloud, &Vector3::zeros()).unwrap();
    let mut h = handover::register(&site, &cloud, &ap, &anchor.covariance(), ground, floor, &p);
    let mut checks = json!({});
    if h.registration_passed {
        for (key, opts) in req["direct"].as_object().unwrap() {
            let start = Pose {
                r: m * h.pose.r,
                t: m * h.pose.t + c,
            };
            let (result, fit) = aerial(req, &cloud, Some(start), opts);
            let direct = result.map(|v| Pose {
                r: m.transpose() * v.r,
                t: m.transpose() * (v.t - c),
            });
            let mut candidate = h.clone();
            candidate.close(direct.as_ref());
            checks[key] = json!({"direct":fit,"handover":candidate});
        }
    }
    h.close(None);
    println!(
        "{}",
        json!({"arm":name,"site_fit":h,"direct_checks":checks,"rotations":count})
    );
}

fn main() {
    let req: Value = serde_json::from_reader(io::stdin()).unwrap();
    if req["replay"].is_object() {
        return replay(&req);
    }
    if req["anchors"].is_string() || req["manual"].is_array() {
        parked(&req);
        return;
    }
    let cloud: Vec<[f32; 3]> = serde_json::from_value(req["xyz"].clone()).unwrap();
    for (key, arm) in req["direct"].as_object().unwrap() {
        let (_, fit) = aerial(&req, &cloud, None, arm);
        println!("{}", json!({"arm":key,"direct":fit}));
    }
}

fn load_cloud(file: &Path) -> anyhow::Result<Vec<[f32; 3]>> {
    let pts = pb::PointBlock::decode(&fs::read(file)?[..])?;
    anyhow::ensure!(
        pts.x.len() == pts.y.len() && pts.y.len() == pts.z.len(),
        "incomplete point block"
    );
    Ok((0..pts.x.len())
        .map(|i| [pts.x[i], pts.y[i], pts.z[i]])
        .collect())
}

struct Offline<'a>(&'a Value);
impl gerardus::slam::Sites for Offline<'_> {
    fn site_points(
        &self,
        anchor: &gerardus::slam::anchors::Anchor,
    ) -> anyhow::Result<Vec<[f32; 3]>> {
        let item = &self.0[&anchor.scan_id];
        anyhow::ensure!(item["token"] == anchor.l16_token, "unexpected anchor");
        load_cloud(path(&item["blob"]))
    }
    fn direct(
        &self,
        anchor: &gerardus::slam::anchors::Anchor,
        common: &gerardus::slam::anchors::CommonFrame,
        cloud: &[[f32; 3]],
        initial: &Pose,
    ) -> anyhow::Result<Option<Pose>> {
        let item = &self.0[&anchor.scan_id];
        let (m, c) = anchor.site_frame().transform_from(common);
        let start = Pose {
            r: m * initial.r,
            t: m * initial.t + c,
        };
        let (result, fit) = aerial(item, cloud, Some(start), &self.0["replay"]["direct"]);
        println!("{}", json!({"site":anchor.l16_token,"direct":fit}));
        Ok(result.map(|v| Pose {
            r: m.transpose() * v.r,
            t: m.transpose() * (v.t - c),
        }))
    }
}

fn replay(req: &Value) {
    let opts = &req["replay"];
    let mut cfg = gerardus::slam::Config::default();
    let iv = |v: &Value| Some((number(&v[0]), number(&v[1])));
    cfg.window = iv(&opts["window"]);
    cfg.start_parked = iv(&opts["start"]);
    cfg.end_parked = iv(&opts["end"]);
    cfg.handover.max_range_m = number(&opts["range_m"]);
    cfg.handover.voxel_m = number(&opts["grid_m"]);
    cfg.handover.candidates = opts["candidates"].as_u64().unwrap() as usize;
    let anchors: Anchors =
        serde_json::from_slice(&fs::read(path(&req["anchors"])).unwrap()).unwrap();
    let out = path(&req["output"]);
    fs::create_dir(out).unwrap();
    let export = Export::open(path(&req["export"])).unwrap();
    let report = gerardus::slam::run(&export, Some(&anchors), &cfg, &Offline(req), out, &|s| {
        eprintln!("{s}")
    })
    .unwrap();
    println!(
        "{}",
        json!({"run":report.bridge_run_id,"ends":report.handovers})
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn odometry_uses_scalar_first_quaternions() {
        let v = read_pose(&json!({"p_m":[1,2,3],"q_wxyz":[0.0,0.0,0.0,1.0]}));
        assert_eq!(v.t, Vector3::new(1., 2., 3.));
        assert_eq!(v.r * Vector3::x(), -Vector3::x());
    }

    #[test]
    fn native_gate_values_remain_unchanged() {
        let p = handover::Params::default();
        assert_eq!(
            (p.search_xy_m, p.search_step_m, p.voxel_m, p.candidates),
            (4., 1., 0.1, 5)
        );
        let a = align::default_options();
        assert_eq!(
            (a.seed_count, a.seed_translation_m, a.seed_yaw_deg),
            (20, 5., 30.)
        );
    }
}
