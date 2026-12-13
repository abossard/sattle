"""Offline writer and optional real-engine regressions. Set SATTLE_TEST_CLI to the built sattle.dll."""
from copy import deepcopy
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch
import sys
import unittest

import capture
from test_capture import DEPLOYMENT, POD, REPLICA_SET, SERVICE, SLICE, listed, meta, native
from test_relist import C, PODS, marker, relist, replace_uid, watch

ROOT = Path(__file__).resolve().parents[2]
CLI = os.environ.get("SATTLE_TEST_CLI")
OLD = deepcopy(POD)
OLD["status"]["podIP"] = "192.0.2.2"
NEW = replace_uid(OLD)
CLIENT = replace_uid(deepcopy(OLD), "client")
CLIENT["metadata"]["name"] = "client"
CLIENT["status"]["podIP"] = "192.0.2.1"


def time(second):
    return f"2026-01-01T00:00:{second:02}Z"


def flow(second, *, reply=False, address="192.0.2.2"):
    value = dict(uuid=f"f{second}", time=time(second), verdict="FORWARDED",
                 traffic_direction="EGRESS", trace_observation_point="FROM_ENDPOINT",
                 IP=dict(source="192.0.2.1", destination=address),
                 l4=dict(TCP=dict(source_port=32123, destination_port=8080, flags=dict(SYN=True))),
                 source=dict(cluster_name=C, namespace="shop", pod_name="client"),
                 destination=dict(cluster_name=C, namespace="shop", pod_name=OLD["metadata"]["name"]))
    if reply is not None:
        value["is_reply"] = reply
    return native("hubble", {"flow": value}, key=value["uuid"])


def ordered(*events):
    return [dict(e, seq=i, capturedAt=time(i)) for i, e in enumerate(events)]


def wrapped(mode):
    events = ordered(listed("Pod", OLD), *relist(NEW))
    return [dict(native("eventhub:sattle-ingest", e, {"partitionId": "0", "sequenceNumber": i}),
                 capturedAt=time({"tied": 4, "descending": 4-i, "normal": i}[mode]), seq=i)
            for i, e in enumerate(events)]


def write_records(events, directory):
    src, dst = Path(directory)/"input", Path(directory)/"output"
    src.mkdir()
    (src/"events.ndjson").write_text("".join(json.dumps(e)+"\n" for e in events))
    capture.main([str(src), str(dst)])
    return [json.loads(r) for r in (dst/"events.ndjson").read_text().splitlines()]


class ReplayTests(unittest.TestCase):
    def test_writer_with_broker_order_ties_and_explicit_delete(self):
        for events in [*(wrapped(m) for m in ("normal", "descending", "tied")),
                       ordered(listed("Pod", OLD), watch(OLD, "DELETED"), listed("Pod", NEW))]:
            with TemporaryDirectory() as folder:
                r = [e for e in write_records(events, folder) if e["source"] == "records:PodRow"]
                self.assertEqual([e["payload"]["key"] for e in r], [C+"/pod-1", C+"/pod-1", C+"/new"])
                self.assertTrue(r[1]["payload"]["deleted"])
                self.assertGreater(capture.instant(r[1]["capturedAt"]), capture.instant(r[0]["capturedAt"]))

    def test_direction_gap_time_ip_and_redelivery(self):
        packets = ordered(listed("Pod", CLIENT), listed("Pod", OLD), flow(2),
                          marker("watch-expired", PODS), flow(4), *relist(NEW),
                          flow(6), flow(9), flow(10, address="192.0.2.3"), flow(11, reply=None), flow(2))
        records = [e["payload"]["values"] for _, group in capture.convert(packets)
                   for e in group if e["source"] == "records:FlowRow" and "values" in e["payload"]]
        self.assertEqual([v["dstUid"] for v in records], ["pod-1", None, None, "new", None, "new"])
        self.assertIsNone(records[-1]["isReply"])
        self.assertEqual((records[0]["srcPort"], records[0]["dstPort"]), (32123, 8080))
        self.assertEqual(records[0]["observationPoint"], "FROM_ENDPOINT")
        with self.assertRaisesRegex(ValueError, "conflicting Hubble"):
            list(capture.convert(ordered(flow(2), flow(2, reply=True))))

    def test_a_complete_relist_gives_one_identified_group(self):
        *_, (_, records) = capture.convert(ordered(listed("Pod", OLD), *relist(NEW)))
        self.assertEqual(len(records), 4)
        self.assertEqual(len({r["meta"]["receiptGroup"] for r in records}), 1)
        self.assertEqual([r["meta"]["index"] for r in records], list(range(4)))
        for r in records:
            self.assertEqual(r["meta"]["size"], 4)
            self.assertEqual(r["meta"]["listVersion"], "42")
            self.assertEqual(r["meta"]["position"], time(3))

        start, item, end = relist(deepcopy(OLD))
        item["key"] = "object@12"
        item["payload"]["metadata"]["resourceVersion"] = "12"
        *_, (_, records) = capture.convert(ordered(start, item, end))
        self.assertTrue(all(r["meta"]["sourceId"] == "object@12" and r["meta"]["sourceVersion"] == "12"
                            and r["meta"]["listVersion"] == "42" for r in records))
        *_, (_, [complete]) = capture.convert(ordered(listed("Pod", OLD), start, item, end))
        self.assertEqual(complete["payload"], {})
        self.assertEqual(complete["meta"]["listVersion"], "42")
        with TemporaryDirectory() as tmp:
            records = write_records(ordered(listed("Pod", OLD), *relist(NEW)), tmp)
            self.assertEqual([r["meta"]["index"] for r in records[-4:]], [0, 1, 2, 3])
            self.assertEqual(records[-4]["source"], records[-3]["source"])
            self.assertEqual(records[-2]["source"], records[-1]["source"])

    def test_disputed_versions_are_independent_of_delivery_order(self):
        one = deepcopy(OLD)
        one["metadata"]["resourceVersion"] = "43"
        two = deepcopy(one)
        two["status"]["conditions"][0]["status"] = "False"
        for a, b in [(one, two), (two, one)]:
            with self.subTest(first=a["status"]["conditions"][0]["status"]):
                messages = [watch(x, "MODIFIED") for x in (a, a, b)]
                with self.assertRaisesRegex(ValueError, "conflict"):
                    list(capture.convert(ordered(*messages)))

    def test_unknown_scope_invalidates_bindings(self):
        gap = native("sattle-forwarder", {"event": "watch-expired"})
        *_, (_, [record]) = capture.convert(ordered(listed("Pod", CLIENT), listed("Pod", OLD), gap, flow(3)))
        self.assertIsNone(record["payload"]["values"]["dstUid"])

    def test_missing_positions_give_a_gap(self):
        first, start, _, end = wrapped("normal")
        *_, (_, records) = capture.convert([first, start, end])
        self.assertTrue(any(r["payload"].get("reason") == "sequenceGap" for r in records))

        wrong = deepcopy(first)
        wrong["payload"]["payload"] = NEW
        with self.assertRaisesRegex(ValueError, "conflict"):
            list(capture.convert([first, wrong]))
        for field in ("partitionId", "sequenceNumber"):
            absent = deepcopy(first)
            del absent["meta"][field]
            [(_, [mark])] = capture.convert([absent])
            self.assertEqual(mark["payload"]["reason"], "sequenceGap")

    def test_a_file_name_cannot_order_a_flow_and_a_replacement(self):
        for suffix, expected in [("000000000", None), ("000000001", "new")]:
            for name in ("a", "z"):
                with self.subTest(suffix=suffix, file=name), TemporaryDirectory() as tmp:
                    src, dst = Path(tmp)/"input", Path(tmp)/"output"
                    src.mkdir()
                    old, other, new = ordered(listed("Pod", OLD), listed("Pod", CLIENT), listed("Pod", NEW))
                    new["capturedAt"] = f"2026-01-01T00:00:02.{suffix}Z"
                    packet = flow(2)
                    at = "2026-01-01T00:00:02.000000002Z" if expected else time(2)
                    packet["capturedAt"] = packet["payload"]["flow"]["time"] = at
                    (src/"k.ndjson").write_text("".join(json.dumps(x)+"\n" for x in [old, other, new]))
                    file = name + ".ndjson"
                    (src/file).write_text(json.dumps(packet)+"\n")
                    capture.main([str(src), str(dst)])
                    row = json.loads((dst/file).read_text())
                    self.assertEqual(row["payload"]["values"]["dstUid"], expected)
                    self.assertEqual(row["payload"]["values"]["srcUid"], "client")

    def test_nanos_before_binding_are_not_current(self):
        event = flow(1)
        event["payload"]["flow"]["time"] = "2026-01-01T00:00:00.000000001Z"
        start = {**listed("Pod", NEW), "capturedAt": "2026-01-01T00:00:00.000000002Z"}
        _, (_, [record]) = capture.convert([start, event])
        self.assertIsNone(record["payload"]["values"]["dstUid"])

    def test_duplicate_relist_and_watch_do_not_regress_state(self):
        snapshot = relist(OLD)
        early, later = watch(deepcopy(OLD), "MODIFIED"), watch(deepcopy(OLD), "MODIFIED")
        for i, e in enumerate((early, later)):
            e["payload"]["object"]["metadata"]["resourceVersion"] = str(43+i)
        later["payload"]["object"]["status"]["conditions"][0]["status"] = "False"
        result = list(capture.convert(ordered(*snapshot, early, later, early, *snapshot, flow(8))))
        self.assertFalse(any(rows for _, rows in result[5:-1]))
        self.assertEqual(result[-1][1][0]["payload"]["values"]["dstUid"], "pod-1")

    def test_query_lab_replays_broker_order_and_surfaces_failed_poll_before_database(self):
        with patch.object(sys, "path", [str(ROOT / "lab/gql"), *sys.path]):
            from gql_lab import GqlHealthLab, LabError
        lab = Mock()
        GqlHealthLab.load_envelopes(lab, wrapped("descending"))
        self.assertEqual([c.args[0].envelope["meta"]["sequenceNumber"] for c in lab._ingest_entry.call_args_list],
                         [0, 1, 2, 3])
        self.assertTrue(lab._ingest_entry.call_args.args[1][0]["payload"]["deleted"])
        with TemporaryDirectory() as tmp:
            error = {"stream": "app-requests", "capturedAt": time(1), "response": {"error": {"code": "PartialError"}}}
            (Path(tmp)/"responses.ndjson").write_text(json.dumps(error))
            with self.assertRaisesRegex(LabError, "PartialError"):
                GqlHealthLab.load_collector_replay(lab, tmp)
        lab.load_envelopes.assert_not_called()

    def test_loss_controls_keep_unknown_count_separate_from_zero(self):
        for n in (0, 1, 2, None, "bad", -1):
            e = native("hubble", {"lost_events": {"num_events_lost": n}})
            [(_, [mark])] = capture.convert([e])
            known = type(n) is int and n >= 0
            self.assertEqual(mark["meta"]["countKnown"], known)
            self.assertEqual(mark["payload"]["lost"], n if known else 0)
            if not known:
                self.assertEqual(mark["payload"]["reason"], "unknownLossCount")

    @unittest.skipUnless(CLI, "set SATTLE_TEST_CLI for local .NET replay")
    def test_current_identity_and_flow_retraction(self):
        base = [listed("Pod", CLIENT), listed("Pod", OLD)]
        replacement = [*base, flow(2), *relist(CLIENT, NEW)]
        target = deepcopy(OLD)
        target["metadata"]["ownerReferences"] = [dict(kind="StatefulSet", uid="db", name="db", controller=True)]
        controllers = [listed("Deployment", DEPLOYMENT), listed("ReplicaSet", REPLICA_SET),
                       listed("Service", SERVICE), listed("EndpointSlice", SLICE),
                       listed("StatefulSet", dict(metadata=meta("db", "db"), spec=DEPLOYMENT["spec"])),
                       listed("DaemonSet", dict(metadata=meta("worker", "agent"))),
                       listed("CronJob", dict(metadata=meta("timer", "cron"))),
                       listed("Job", dict(metadata=meta("tick", "job", ownerReferences=[
                           dict(kind="CronJob", uid="cron", name="timer", controller=True)]))),
                       listed("Pod", CLIENT), listed("Pod", target), flow(10)]
        changed = [*controllers, listed("ReplicaSet", replace_uid(REPLICA_SET, "other")),
                   listed("Service", replace_uid(SERVICE, "other-service"))]
        cases = [
            ("controllers", ordered(*controllers), {"client", "pod-1"}, True),
            ("new-controller", ordered(*changed), {"client", "pod-1"}, True),
            ("tied", wrapped("tied"), {"new"}, False),
            ("descending", wrapped("descending"), {"new"}, False),
            ("delete", ordered(base[1], watch(OLD, "DELETED"), listed("Pod", NEW)), {"new"}, False),
            ("gap", ordered(base[1], marker("watch-expired"), *relist(NEW),
                            native("hubble", {"lost_events": {"num_events_lost": None}})), {"new"}, False),
            ("unknown", ordered(*base, flow(2, reply=None)), {"client", "pod-1"}, False),
            ("before", ordered(*base, flow(2)), {"client", "pod-1"}, True),
            ("replaced", ordered(*replacement), {"client", "new"}, False),
            ("new-flow", ordered(*replacement, flow(7)), {"client", "new"}, True),
        ]
        identities = {}
        for case, events, expected, called in cases:
            for chunk in (1, 50, 2000):
                with self.subTest(case=case, chunk=chunk), TemporaryDirectory() as tmp:
                    write_records(events, tmp)
                    run = subprocess.run(["dotnet", CLI, "replay", str(Path(tmp)/"output"), "--defs",
                                          str(ROOT/"engine/tutorial"), "--space", "azureTutorial",
                                          "--chunk", str(chunk), "--out", str(Path(tmp)/"result")],
                                         capture_output=True, text=True, check=True)
                    self.assertIn("rejected records: 0", run.stdout)
                    self.assertIn("conflicts: 0 property", run.stdout)
                    graph = json.loads((Path(tmp)/"result/master.final.snapshot.json").read_text())["extent"]
                    pods = {}
                    for entity in graph["entities"]:
                        if entity["type"]["value"] == "Pod":
                            props = {p["property"]["value"]: p["value"]["value"] for p in entity["properties"]}
                            uid = props["uid"]
                            self.assertNotIn(uid, pods)
                            pods[uid] = entity["id"]["value"]
                            self.assertEqual(identities.setdefault(uid, pods[uid]), pods[uid])
                    self.assertEqual(set(pods), expected)
                    calls = [(e["source"]["value"], e["target"]["value"]) for e in graph["relationships"]
                             if e["type"]["value"] == "PodCalls"]
                    self.assertEqual(calls, [(pods["client"], pods.get("new", pods.get("pod-1")))] if called else [])
                    if case in ("controllers", "new-controller"):
                        before = case == "controllers"
                        edges = [e["type"]["value"] for e in graph["relationships"]]
                        self.assertEqual(edges.count("PodOwnedBy"), int(before))
                        self.assertEqual(edges.count("BacksService"), int(before))
                        self.assertEqual(edges.count("ControllerOwner"), 2)
                        workloads = json.loads((Path(tmp)/"result/workloads.final.snapshot.json").read_text())["extent"]
                        ids = {p["value"]["value"]: e["id"]["value"] for e in workloads["entities"]
                               if e["type"]["value"] == "Controller" for p in e["properties"]
                               if p["property"]["value"] == "uid"}
                        self.assertEqual(set(ids), {"rs-1" if before else "other", "dep-1", "db", "agent", "cron", "job"})
                        traffic = [(e["source"]["value"], e["target"]["value"]) for e in workloads["relationships"]
                                   if e["type"]["value"] == "ControllerTraffic"]
                        self.assertEqual(traffic, [(ids["rs-1"], ids["db"])] if before else [])
        self.assertNotEqual(identities["pod-1"], identities["new"])


if __name__ == "__main__":
    unittest.main()
