"""Check the completed physical runs. Keep failed and unreachable tasks in the denominator."""
import csv
import json
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parents[2] / "docs/SIM35"


def read(name):
    return json.loads((ROOT / (name + ".json")).read_text(encoding="utf-8"))


def check(value, msg):
    if not value:
        raise ValueError(msg)


def verify_trial(r):
    check(int(r["collisions"]) == int(r["wrong"]) == 0, "碰撞或错送 " + str(r["seed"]))
    check(float(r["meanMm"]) < 30, "平均定位误差超限")
    check(float(r["worstMm"]) < 15, "放置误差超限")
    check(abs(float(r["seconds"]) - int(r["physics"]) * 0.005) <= 0.006, "物理时间不匹配")
    check(int(r["scans"]) > 0 and int(r["fixes"]) > 0, "缺少传感器更新")


def summarize(name, start, n):
    with (ROOT / (name + ".csv")).open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    check([int(r["seed"]) for r in rows] == list(range(start, start+n)), "随机种子缺失或重复")
    check(len({r["signature"] for r in rows}) == n, "场景指纹重复")
    for r in rows:
        verify_trial(r)
        check(r["status"] in {"ok", "stop"}, "未完成的任务")
        if r["status"] == "ok":
            check(int(r["completed"]) == 1 and int(r["checks"]) >= 1, "交付缺少复核")
            if name == "clutter":
                check(int(r["arm"]) == 1, "右臂测试选错侧")
        else:
            check(int(r["completed"]) == 0, "异常停机后交付")
    delivered = sum(int(r["completed"]) for r in rows)
    found = sum(int(r["found"]) for r in rows)
    check(delivered/n >= .90 and found/n >= .95, "随机交付或寻物成功率不足")
    steps = sum(int(r["physics"]) for r in rows)
    def weighted(key):
        return round(sum(float(r[key])*int(r["physics"]) for r in rows)/steps, 4)
    return dict(cases=n, found=found, delivered=delivered, successPct=round(delivered*100/n, 2),
                reasons=dict(Counter(r["reason"] for r in rows)),
                starts=dict(Counter(r["home"] for r in rows)),
                rejected=[int(r["seed"]) for r in rows if r["status"] != "ok"],
                steps=steps, seconds=round(.005*steps,3),
                distanceM=round(sum(float(r["distance"]) for r in rows),2),
                waits=sum(int(r["waits"]) for r in rows),
                fusedMeanMm=weighted("meanMm"), odometryMeanMm=weighted("encoderMm"),
                maxPlacementMm=max(float(r["worstMm"]) for r in rows),
                collisions=0, wrong=0)


def audit():
    tests = {t["id"]: t for t in read("scenarios")}
    check(len(tests) == 9, "演示用例数有误")
    for case in tests.values():
        verify_trial(case)
        check(case["status"] == ("stop" if case["id"] in {"ambiguous", "loss"} else "ok"), case["id"])
    check(tests["memory"]["forgot"] == 1, "未清除旧记忆")
    check(tests["replan"]["replans"] > 0 and tests["search"]["waits"] > 0, "避让或重规划未触发")
    check(tests["restore"]["restored"] == 1 and tests["chain"]["completed"] == 3, "连续任务错误")
    check(tests["tray"]["completed"] == 1 and tests["two"]["completed"] == 2, "双臂计数错误")
    soak = read("soak")
    verify_trial(soak)
    check(soak["status"] == "ok" and soak["requests"] == soak["completed"] == len(soak["ledger"]) == 200, "连续测试未达标")
    check(soak["memory"] == 199, "连续任务记忆复查错误")
    check(len({(r["uid"], r["body"]) for r in soak["ledger"]}) == 1, "物品身份发生变化")
    for i, r in enumerate(soak["ledger"]):
        check(r["arm"] == i%2 and r["to"] == ("客厅" if i%2 else "书房")+"交付点", "左右臂或目的地错误")
    return dict(random=summarize("random", 1, 500), clutter=summarize("clutter", 501, 100),
                soak={k:v for k,v in soak.items() if k not in ("events","ledger")},
                demo={k:v["reason"] for k,v in tests.items()})


if __name__ == "__main__":
    report = json.dumps(audit(), ensure_ascii=False, indent=2)
    (ROOT / "summary.json").write_bytes((report+"\n").encode("utf-8"))
    print(report)
