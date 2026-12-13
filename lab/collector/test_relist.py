"""Offline regression tests for the forwarder and native collector boundary."""
from copy import deepcopy
import unittest

from test_capture import POD, SERVICE, DEPLOYMENT, SLICE, FLOW, native, listed, converted, rows
import capture


C = "aks-example"
PODS = "/api/v1/pods"
SERVICES = "/api/v1/services"
SLICES = "/apis/discovery.k8s.io/v1/endpointslices"


def marker(event, path=PODS, cluster=C, **fields):
    return native("sattle-forwarder", {"event": event, "reason": "expired", "path": path, **fields},
                  {"cluster": cluster})


def relist(*objects, path=PODS, cluster=C, version="42"):
    kind = capture.LIST_KINDS[path]
    meta = {"cluster": cluster, "path": path, "relist": "expired",
            "list": {"kind": kind + "List", "resourceVersion": version}}
    return [marker("relist-start", path, cluster),
            *(native("kubernetes-list", obj, meta) for obj in objects),
            marker("relist-end", path, cluster, count=len(objects), resourceVersion=version)]


def replace_uid(obj, uid="new"):
    return {**obj, "metadata": {**obj["metadata"], "uid": uid}}


def watch(obj, event="ADDED"):
    return native("kubernetes-watch", {"type": event, "object": {"kind": "Pod", **obj}}, {"cluster": C})


def keys(records):
    return [(r["key"], bool(r["payload"].get("deleted"))) for r in records]


class RelistTests(unittest.TestCase):
    def setUp(self):
        self.initial = listed("Pod", POD)
        self.new = replace_uid(POD)
        self.old_keys = [("PodRow/aks-example/pod-1", True), ("KubernetesLinkRow/aks-example/pod-1", True)]
        self.new_keys = [("PodRow/aks-example/new", False), ("KubernetesLinkRow/aks-example/new", False)]

    def test_completion_removes_old_owner_before_reuse_and_deduplicates(self):
        start, item, end = relist(self.new)
        events = [self.initial, start, item, item, end, *relist(self.new), watch(POD, "DELETED")]
        steps = list(capture.convert(events))
        self.assertTrue(all(a is b for (a, _), b in zip(steps, events, strict=True)))
        self.assertEqual(keys(steps[4][1]), self.old_keys + self.new_keys)
        self.assertFalse(any(step[1] for step in steps[1:4] + steps[5:]))

    def test_same_name_watch_and_unframed_snapshot_retire_only_prior_incarnation(self):
        for replacement in [watch(self.new), listed("Pod", self.new)]:
            other = deepcopy(self.initial)
            other["meta"]["cluster"] = "other"
            *_, (_, updates) = capture.convert([self.initial, other, replacement])
            self.assertEqual(keys(updates), self.old_keys + self.new_keys)

    def test_partial_failed_malformed_filtered_or_unversioned_cannot_sweep(self):
        start, item, end = relist(self.new)
        bad_item = deepcopy(item)
        bad_item["payload"]["metadata"].pop("uid")
        for suffix in ([], [item], [item, marker("relist-failed"), end], [bad_item, end],
                       [item, marker("relist-end", count=2, resourceVersion="42")],
                       [item, marker("relist-end", count=1, resourceVersion="wrong")],
                       [item, marker("relist-end", count=1)],
                       [item, marker("relist-end", count=True, resourceVersion="42")],
                       [item, marker("relist-end", count=1, resourceVersion="42", **{"continue": "more"})],
                       [item, marker("relist-end", PODS+"?limit=1", count=0, resourceVersion="42")],
                       [item, marker("relist-end", cluster="other", count=1, resourceVersion="42")]):
            with self.subTest(suffix=suffix):
                output = list(capture.convert([self.initial, start, *suffix, *relist()]))
                self.assertFalse(any("key" in row["payload"] for _, updates in output[1:-1] for row in updates))
                self.assertEqual(keys(output[-1][1]), self.old_keys)

    def test_watch_interleaving_prevents_stale_snapshot_overwriting_newer_state(self):
        start, old, end = relist(POD)
        *_, (_, change), (_, stale) = capture.convert([self.initial, start, old, watch(self.new), end])
        self.assertEqual(keys(change), self.old_keys + self.new_keys)
        self.assertEqual(stale, [])

    def test_interleaved_clusters_and_kinds_do_not_sweep_each_other(self):
        a, b = relist(), relist(cluster="other")
        other = deepcopy(self.initial)
        other["meta"]["cluster"] = "other"
        *_, (_, left), (_, right), (_, begin), (_, service_end) = capture.convert([
            self.initial, other, listed("Service", SERVICE), a[0], b[0], a[1], b[1], *relist(path=SERVICES)])
        self.assertEqual(keys(left), self.old_keys + [("SelectsRow/aks-example/shop/svc-1/pod-1", True)])
        self.assertEqual(keys(right), [(key.replace(C, "other"), True) for key, _ in self.old_keys])
        self.assertEqual(keys(service_end), [("ServiceRow/aks-example/svc-1", True)])

    def test_replacing_a_service_replaces_its_selector_support(self):
        events = [listed("Deployment", DEPLOYMENT), listed("Service", SERVICE),
                  *relist(replace_uid(SERVICE), path=SERVICES), *relist(path=SERVICES, version="43")]
        result = list(capture.convert(events))
        self.assertEqual(keys(result[4][1]), [("ServiceRow/aks-example/svc-1", True),
                                              ("ServiceRow/aks-example/new", False),
                                              ("SelectsRow/aks-example/shop/new/dep-1", False),
                                              ("SelectsRow/aks-example/shop/svc-1/dep-1", True)])
        self.assertEqual(rows(result[-1][1]), {"ServiceRow/aks-example/new": "deleted",
                                               "SelectsRow/aks-example/shop/new/dep-1": "deleted"})
        *_, (_, deleted) = capture.convert([listed("EndpointSlice", SLICE), *relist(path=SLICES)])
        self.assertEqual(len(deleted), 2)
        self.assertTrue(all(r["payload"]["deleted"] for r in deleted))

    def test_stale_uid_duplicate_snapshot_and_invalid_watch_cannot_undo_replacement(self):
        empty = relist()
        stale = [watch(POD, "MODIFIED"), watch(POD, "BROKEN"), *empty, *relist(POD, version="41")]
        result = list(capture.convert([self.initial, *empty, watch(self.new), *stale]))
        self.assertEqual(keys(result[3][1]), self.new_keys)
        self.assertFalse(any(r for _, updates in result[4:] for r in updates if "key" in r["payload"]))

    def test_watch_versions_do_not_order_unrelated_name_slots(self):
        first = deepcopy(POD)
        first["metadata"]["resourceVersion"] = "44"
        other = replace_uid(first)
        other["metadata"].update(name="other", resourceVersion="43")
        older = deepcopy(first)
        older["metadata"]["resourceVersion"] = "42"
        older["status"]["conditions"][0]["status"] = "False"
        for events in ([watch(first), watch(other)], [watch(other), watch(first)]):
            left, right, stale = capture.convert([*events, watch(older)])
            self.assertTrue(left[1] and right[1])
            self.assertFalse(stale[1])

    def test_legacy_start_preamble_and_unclean_restart(self):
        def legacy(obj, version):
            start, item, end = relist(obj, version=version)
            for event in start, end:
                event.pop("meta")
                event["payload"]["reason"] = "start"
            item["meta"]["relist"] = "start"
            return [start, native("sattle-forwarder", {"event": "start", "cluster": C}), item, end]
        result = list(capture.convert(legacy(POD, "5") + legacy(self.new, "7")))
        self.assertEqual(keys(result[-1][1]), self.old_keys + self.new_keys)

    def test_invalid_snapshot_items_fail_closed(self):
        for defect in ("namespace", "kind", "continue", "uid-move"):
            start, item, end = relist(deepcopy(self.new))
            if defect == "namespace":
                del item["payload"]["metadata"]["namespace"]
            elif defect == "kind":
                item["payload"]["kind"] = "Service"
            elif defect == "continue":
                item["meta"]["list"]["continue"] = "more"
            else:
                item["payload"]["metadata"].update(uid="pod-1", name="changed")
            *_, (_, records) = capture.convert([self.initial, start, item, end])
            self.assertFalse(any("key" in r["payload"] for r in records), defect)

    def test_forwarder_loss_interrupts_reconciliation(self):
        start, item, end = relist(self.new)
        loss = marker("dropped", count=7)
        _, _, _, (_, gap), (_, tail) = capture.convert([self.initial, start, item, loss, end])
        self.assertEqual(gap[0]["payload"], {"lost": 0, "reason": "forwarderDropped"})
        self.assertEqual(gap[0]["meta"]["count"], 7)
        self.assertEqual(tail, [])

    def test_event_hub_wrapper_and_original_envelope_identity(self):
        events = [self.initial, *relist(self.new)]
        wrappers = [native("eventhub:sattle-ingest", e, {"partitionId": "0", "sequenceNumber": i})
                    for i, e in enumerate(events)]
        steps = list(capture.convert(wrappers))
        self.assertIs(steps[-1][0], wrappers[-1])
        self.assertGreater(capture.instant(steps[-1][1][0]["capturedAt"]), capture.instant(wrappers[-1]["capturedAt"]))
        self.assertEqual(steps[-1][1][0]["meta"]["position"], wrappers[-1]["capturedAt"])
        self.assertEqual(keys(steps[-1][1]), self.old_keys + self.new_keys)
        self.assertEqual(converted(native("eventhub:sattle-hubble", native("hubble", FLOW))), [])


if __name__ == "__main__":
    unittest.main()
