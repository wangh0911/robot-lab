"""Validate simulated observations against ROS 2 Jazzy message layouts without a ROS installation."""
import json
import math
from pathlib import Path
import numpy as np
from rosbags.typesys import Stores, get_typestore

store = get_typestore(Stores.ROS2_JAZZY)
ty = store.types


def messages(sample):
    n = round(sample["t"] * 1e9)
    stamp = ty["builtin_interfaces/msg/Time"](n // 10**9, n % 10**9)
    header = ty["std_msgs/msg/Header"]
    quat = ty["geometry_msgs/msg/Quaternion"]
    vector = ty["geometry_msgs/msg/Vector3"]
    point = ty["geometry_msgs/msg/Point"]
    pose = ty["geometry_msgs/msg/Pose"]

    def rotation(a):
        return quat(0., 0., math.sin(a / 2), math.cos(a / 2))

    def tf(parent, child, x, y, a):
        value = ty["geometry_msgs/msg/Transform"](vector(x, y, 0.), rotation(a))
        return ty["geometry_msgs/msg/TransformStamped"](header(stamp, parent), child, value)

    p, o = sample["pose"], sample["odom"]
    a = p["a"] - o["a"]
    c, s = math.cos(a), math.sin(a)
    x = p["x"] - c * o["x"] + s * o["y"]
    y = p["y"] - s * o["x"] - c * o["y"]
    yield "/tf", ty["tf2_msgs/msg/TFMessage"]([
        tf("map", "odom", x, y, a),
        tf("odom", "base_link", o["x"], o["y"], o["a"]),
    ])
    ranges = np.array(sample["ranges"], dtype=np.float32)
    delta = math.tau / len(ranges)
    yield "/scan", ty["sensor_msgs/msg/LaserScan"](
        header(stamp, "base_link"), 0., math.tau - delta, delta, 0., .05, .01, 12.,
        ranges, np.array([], dtype=np.float32))
    cells = np.array([{'?': -1, '.': 0, '#': 100}[t] for t in sample["cells"]], dtype=np.int8)
    origin = pose(point(0., 0., 0.), rotation(0.))
    info = ty["nav_msgs/msg/MapMetaData"](stamp, .1, 80, 54, origin)
    yield "/map", ty["nav_msgs/msg/OccupancyGrid"](header(stamp, "map"), info, cells)


def check():
    samples = json.loads(Path("tmp/sensors39.json").read_text())
    sizes = {}
    for frame in samples:
        for topic, message in messages(frame):
            name = message.__msgtype__
            raw = store.serialize_cdr(message, name)
            other = store.deserialize_cdr(raw, name)
            assert store.serialize_cdr(other, name) == raw
            if topic == "/map":
                assert other.info.width * other.info.height == len(other.data) == 4320
                assert set(other.data) <= {-1, 0, 100}
            elif topic == "/scan":
                assert len(other.ranges) == 36 and np.all(np.isfinite(other.ranges))
            else:
                m, b = (t.transform for t in other.transforms)
                a = 2 * math.atan2(m.rotation.z, m.rotation.w)
                x = m.translation.x + b.translation.x * math.cos(a) - b.translation.y * math.sin(a)
                y = m.translation.y + b.translation.x * math.sin(a) + b.translation.y * math.cos(a)
                assert math.hypot(x-frame["pose"]["x"], y-frame["pose"]["y"]) < 1e-6
            sizes[topic] = len(raw)
    report = dict(ros="Jazzy", offline=True, frames=len(samples), cdrMessages=3*len(samples),
                  bytesPerMessage=sizes, middlewareTested=False)
    print(report)
    Path("docs/SIM39/ros.json").write_text(json.dumps(report, indent=2)+"\n", newline="\n")


if __name__ == "__main__":
    check()
