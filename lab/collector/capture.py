#!/usr/bin/env python3
"""Native capture envelopes (lab/CAPTURE-FORMAT.md) as record envelopes of the tutorial's row types.

  capture.py CAPTURE_DIR OUT_DIR

Every *.ndjson under CAPTURE_DIR becomes the file of the same relative path under OUT_DIR, holding the records
its native envelopes give. A native object (a Kubernetes object, a Resource Graph resource) owns the rows it
gives; when it changes or is deleted, the rows it no longer gives are withdrawn. Samples (flows, metric points)
own nothing and are never withdrawn. Physical capture time remains in meta.position. Successive changes to
one Kubernetes key use increasing logical capturedAt values even when a batch shares a receipt time.
"""
from argparse import ArgumentParser
from collections import namedtuple
from datetime import timedelta
import hashlib
import ipaddress
import re
import json
from pathlib import Path
import sys

from sources import compact, digest, instant, iso

Line = namedtuple("Line", "path envelope")
Labelled = namedtuple("Labelled", "kind uid name labels")
CONTROLLERS = {"Deployment", "ReplicaSet", "StatefulSet", "DaemonSet", "Job", "CronJob"}


# Calculations: reading native JSON

def at(value, *path):
    """The value at path, None where a step is missing, null or not an object."""
    for name in path:
        if not isinstance(value, dict):
            return None
        value = value.get(name)
    return value


def text(value, *path):
    v = at(value, *path)
    return v if isinstance(v, str) else None


def filled(s):
    return s or None


def items(value):
    return value if isinstance(value, list) else []


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def time_text(value):
    """The instant text as the source wrote it, None when it is not an instant."""
    if not isinstance(value, str):
        return None
    try:
        instant(value)
    except ValueError:
        return None
    return value


def event_order(timestamp):
    """Order source instants through nanoseconds, including times within one Python microsecond."""
    fraction = re.search(r"\.(\d+)", timestamp)
    residual = (fraction[1] if fraction else "").ljust(9, "0")[6:9]
    return instant(timestamp), int(residual)


def host_of(value):
    """The host a value names, lowercased, without scheme, user, port or path; None when it names none."""
    if not isinstance(value, str):
        return None
    v = value.strip()
    if "://" in v:
        v = v[v.index("://") + 3:]
    if "@" in v:
        v = v[v.index("@") + 1:]
    for i, c in enumerate(v):
        if c in "/?#:;,":
            v = v[:i]
            break
    h = v.lower()
    return h if h and all(c.isascii() and (c.isalnum() or c in ".-") for c in h) else None


def ip(value):
    try:
        return str(ipaddress.ip_address(value)) if isinstance(value, str) else None
    except ValueError:
        return None


# Calculations: Kubernetes objects

def labels_of(value):
    return tuple(sorted((k, v) for k, v in value.items() if isinstance(v, str))) if isinstance(value, dict) else ()


def kubernetes_object(env):
    """(cluster, kind, deleted, object) of a list item or watch event; None for bookmarks, errors and objects
    without uid or name."""
    payload, meta = env.get("payload"), env.get("meta") or {}
    cluster = filled(text(meta, "cluster"))
    if env["source"] == "kubernetes-list":
        listed = text(meta, "list", "kind") or ""
        kind, obj, deleted = listed.removesuffix("List"), payload, False
        if not listed.endswith("List") or text(obj, "kind") not in (None, kind):
            return None
    else:
        if text(payload, "type") not in ("ADDED", "MODIFIED", "DELETED") or not isinstance(at(payload, "object"), dict):
            return None
        obj = payload["object"]
        kind, deleted = text(obj, "kind") or "", text(payload, "type") == "DELETED"
    if cluster is None or not text(obj, "metadata", "uid") or not text(obj, "metadata", "name"):
        return None
    if not kind or (kind not in ("Node", "Namespace") and not text(obj, "metadata", "namespace")):
        return None
    return cluster, kind, deleted, obj


def owner(obj):
    refs = [r for r in items(at(obj, "metadata", "ownerReferences")) if at(r, "controller") is True]
    if len(refs) == 1 and text(refs[0], "kind") in CONTROLLERS:
        return refs[0]
    return None


def ready_of(pod):
    for c in items(at(pod, "status", "conditions")):
        if text(c, "type") == "Ready":
            return {"True": True, "False": False}.get(text(c, "status"))
    return None


def restarts_of(pod):
    statuses = at(pod, "status", "containerStatuses")
    if not isinstance(statuses, list):
        return None
    return sum(c["restartCount"] for c in statuses if isinstance(c, dict) and number(c.get("restartCount")))


def address_of(svc):
    """The load balancer ingress of a Service, else its cluster IP; a headless Service has none."""
    for i in items(at(svc, "status", "loadBalancer", "ingress")):
        a = filled(text(i, "ip") or text(i, "hostname"))
        if a:
            return a
    cluster_ip = text(svc, "spec", "clusterIP")
    return filled(cluster_ip) if cluster_ip != "None" else None


def azure_host(node):
    """The Azure host of a node: its VM, or its scale set for a scale set instance."""
    provider = text(node, "spec", "providerID")
    if provider is None or not provider.lower().startswith("azure://"):
        return None
    rid = provider[len("azure://"):].lower()
    if not rid.startswith("/subscriptions/"):
        return None
    instance = rid.rfind("/virtualmachines/")
    return rid[:instance] if instance > 0 and "/virtualmachinescalesets/" in rid else rid


def link_of(kind, obj):
    ref = owner(obj)
    if kind == "Pod" and ref:
        return "podOwner", text(ref, "name")
    if kind in CONTROLLERS:
        return ("replicaSet" if kind == "ReplicaSet" else "controller"), text(ref, "name")
    if kind == "Node":
        host = azure_host(obj)
        return None if host is None else ("azureHost", host)
    if kind == "Namespace":
        return "namespace", None
    return None


def kubernetes_rows(cluster, kind, obj):
    """The rows a live Kubernetes object gives, {(row type, key): values}."""
    uid, name = obj["metadata"]["uid"], obj["metadata"]["name"]
    ns = text(obj, "metadata", "namespace") or ""
    key = cluster + "/" + uid
    rows = {}
    if kind == "Pod":
        rows["PodRow", key] = {
            "cluster": cluster, "uid": uid, "namespace": ns, "name": name, "phase": text(obj, "status", "phase"),
            "teamLabel": text(obj, "metadata", "labels", "team"), "nodeName": text(obj, "spec", "nodeName"),
            "restarts": restarts_of(obj), "ready": ready_of(obj),
            "serviceAccount": text(obj, "spec", "serviceAccountName")}
    elif kind == "Deployment":
        replicas = at(obj, "spec", "replicas")
        rows["DeploymentRow", key] = {"uid": uid, "cluster": cluster, "namespace": ns, "name": name,
                                      "replicas": int(replicas) if number(replicas) else None}
    elif kind == "Service":
        rows["ServiceRow", key] = {"uid": uid, "cluster": cluster, "namespace": ns, "name": name,
                                   "externalName": text(obj, "spec", "externalName"), "address": address_of(obj)}
    elif kind == "Node":
        provider = text(obj, "spec", "providerID")
        rows["NodeRow", key] = {
            "cluster": cluster, "uid": uid, "name": name,
            "resourceId": provider[len("azure://"):] if provider and provider.lower().startswith("azure://") else None,
            "pool": text(obj, "metadata", "labels", "kubernetes.azure.com/agentpool")
            or text(obj, "metadata", "labels", "agentpool")}
    elif kind == "EndpointSlice":
        owners = [text(ref, "uid") for ref in items(at(obj, "metadata", "ownerReferences"))
                  if text(ref, "kind") == "Service" and at(ref, "controller") is True]
        service_uid = owners[0] if len(owners) == 1 else None
        service = text(obj, "metadata", "labels", "kubernetes.io/service-name")
        for ep in items(at(obj, "endpoints")) if service is not None else []:
            pod_uid = text(ep, "targetRef", "uid") if text(ep, "targetRef", "kind") == "Pod" else None
            for a in items(at(ep, "addresses")):
                if isinstance(a, str):
                    rows["EndpointRow", key + "/" + a] = {"cluster": cluster, "namespace": ns, "service": service,
                                                          "address": a, "podUid": pod_uid, "serviceUid": service_uid}
    link = link_of(kind, obj)
    if link:
        ref = owner(obj)
        rows["KubernetesLinkRow", key] = {"cluster": cluster, "namespace": ns, "kind": link[0], "name": name,
                                          "target": link[1], "uid": uid, "targetUid": text(ref, "uid"),
                                          "targetKind": text(ref, "kind"),
                                          "controllerKind": kind if kind in CONTROLLERS else None}
    return rows


def labelled(cluster, kind, deleted, obj):
    if kind not in CONTROLLERS and kind not in ("Service", "Pod"):
        return None
    scope = (cluster, text(obj, "metadata", "namespace") or "")
    uid, name = obj["metadata"]["uid"], obj["metadata"]["name"]
    if deleted:
        return scope, uid, None
    if kind == "Service":
        labels = () if text(obj, "spec", "type") == "ExternalName" else labels_of(at(obj, "spec", "selector"))
    elif kind == "Pod":
        labels = labels_of(at(obj, "metadata", "labels"))
    else:
        spec = at(obj, "spec", "jobTemplate", "spec") if kind == "CronJob" else at(obj, "spec")
        labels = labels_of(at(spec, "template", "metadata", "labels"))
    return scope, uid, Labelled(kind, uid, name, labels)


def selects(scope, objects):
    cluster, ns = scope
    services = [o for o in objects if o.kind == "Service" and o.labels]
    targets = [o for o in objects if o.kind != "Service" and o.labels]
    return {("SelectsRow", "/".join((cluster, ns, s.uid, d.uid))):
            {"cluster": cluster, "namespace": ns, "service": s.name, "serviceUid": s.uid,
             "targetUid": d.uid, "targetKind": d.kind, "deployment": d.name if d.kind == "Deployment" else None}
            for s in services for d in targets if set(s.labels) <= set(d.labels)}


# Calculations: Azure Resource Graph

def resource_values(row):
    rid, name, kind = text(row, "id"), text(row, "name"), text(row, "type")
    p = at(row, "properties") if isinstance(at(row, "properties"), dict) else None
    v = {"id": rid, "name": name, "type": kind, "location": filled(text(row, "location")),
         "resourceGroup": filled(text(row, "resourceGroup")), "subscriptionId": filled(text(row, "subscriptionId")),
         "parentId": None, "address": None, "linkedId": None, "clientId": None, "principalId": None,
         "scope": None, "roleDefinitionId": None}
    kind = kind.lower()
    if kind == "microsoft.network/privateendpoints":
        dns = items(at(p, "customDnsConfigs"))
        ips = items(at(dns[0], "ipAddresses")) if dns else []
        v["address"] = ips[0] if ips and isinstance(ips[0], str) else None
        links = items(at(p, "privateLinkServiceConnections"))
        v["linkedId"] = filled(text(links[0], "properties", "privateLinkServiceId")) if links else None
        subnet = filled(text(p, "subnet", "id"))
        cut = subnet.lower().find("/subnets/") if subnet else -1
        if cut > 0:
            v["parentId"] = subnet[:cut]
    elif kind == "microsoft.apimanagement/service/backends":
        v["address"] = host_of(filled(text(p, "url")))
        cut = rid.lower().find("/backends/")
        if cut > 0:
            v["parentId"] = rid[:cut]
    elif kind == "microsoft.managedidentity/userassignedidentities":
        v["clientId"], v["principalId"] = filled(text(p, "clientId")), filled(text(p, "principalId"))
    elif kind == "microsoft.authorization/roleassignments":
        v["principalId"], v["scope"] = filled(text(p, "principalId")), filled(text(p, "scope"))
        v["roleDefinitionId"] = filled(text(p, "roleDefinitionId"))
    return v


def network_facts(row):
    """The network evidence of a resource, {(kind, target, address)}, observed at the field that supplied it."""
    p = at(row, "properties")
    if not isinstance(p, dict):
        return set()
    facts = set()

    def add(kind, target, address=None):
        if isinstance(target, str) and target.strip():
            facts.add((kind, target, address))

    def arm(kind, rid):
        if isinstance(rid, str) and rid.lower().startswith("/subscriptions/"):
            add(kind, rid.lower())

    def dns(name, address=None):
        if isinstance(name, str):
            add("dnsName", name.rstrip(".").lower(), address)

    def refs(kind, values):
        for value in items(values):
            arm(kind, text(value, "id"))

    def dns_servers(values):
        for value in items(values):
            add("dnsServer", ip(value))

    def ip_configurations(values):
        for cfg in items(values):
            c = at(cfg, "properties")
            if c is None:
                continue
            address = ip(text(c, "privateIPAddress"))
            add("ip", address)
            arm("subnet", text(c, "subnet", "id"))
            arm("attachment", text(c, "publicIPAddress", "id"))
            refs("attachment", at(c, "loadBalancerBackendAddressPools"))
            for fqdn in items(at(c, "privateLinkConnectionProperties", "fqdns")):
                dns(fqdn, address)

    def prefixes(values):
        for value in items(values):
            add("prefix", value)

    kind = text(row, "type").lower()
    if kind == "microsoft.network/privateendpoints":
        arm("subnet", text(p, "subnet", "id"))
        refs("networkInterface", at(p, "networkInterfaces"))
        for name in ("privateLinkServiceConnections", "manualPrivateLinkServiceConnections"):
            for connection in items(at(p, name)):
                arm("privateLink", text(connection, "properties", "privateLinkServiceId"))
        for config in items(at(p, "customDnsConfigs")):
            dns(text(config, "fqdn"))
            for value in items(at(config, "ipAddresses")):
                address = ip(value)
                if address:
                    add("ip", address)
                    dns(text(config, "fqdn"), address)
        ip_configurations(at(p, "ipConfigurations"))
    elif kind == "microsoft.network/networkinterfaces":
        arm("attachment", text(p, "virtualMachine", "id"))
        arm("attachment", text(p, "networkSecurityGroup", "id"))
        dns(text(p, "dnsSettings", "internalFqdn"))
        dns(text(p, "dnsSettings", "internalDomainNameSuffix"))
        dns_servers(at(p, "dnsSettings", "dnsServers"))
        dns_servers(at(p, "dnsSettings", "appliedDnsServers"))
        ip_configurations(at(p, "ipConfigurations"))
    elif kind == "microsoft.network/publicipaddresses":
        address = ip(text(p, "ipAddress"))
        add("ip", address)
        dns(text(p, "dnsSettings", "fqdn"), address)
        arm("attachment", text(p, "ipConfiguration", "id"))
    elif kind in ("microsoft.network/privatednszones", "microsoft.network/dnszones"):
        dns(text(row, "name"))
    elif kind == "microsoft.network/privatednszones/virtualnetworklinks":
        arm("virtualNetwork", text(p, "virtualNetwork", "id"))
        link = text(row, "id") or ""
        cut = link.lower().find("/virtualnetworklinks/")
        if cut > 0:
            arm("dnsZone", link[:cut])
    elif kind == "microsoft.network/privateendpoints/privatednszonegroups":
        for zone in items(at(p, "privateDnsZoneConfigs")):
            arm("dnsZone", text(zone, "properties", "privateDnsZoneId"))
    elif kind == "microsoft.network/virtualnetworks":
        prefixes(at(p, "addressSpace", "addressPrefixes"))
        for subnet in items(at(p, "subnets")):
            arm("containsSubnet", text(subnet, "id"))
            add("prefix", text(subnet, "properties", "addressPrefix"))
            prefixes(at(subnet, "properties", "addressPrefixes"))
    elif kind == "microsoft.network/loadbalancers":
        ip_configurations(at(p, "frontendIPConfigurations"))
    elif kind == "microsoft.compute/virtualmachinescalesets":
        for nic in items(at(p, "virtualMachineProfile", "networkProfile", "networkInterfaceConfigurations")):
            ip_configurations(at(nic, "properties", "ipConfigurations"))
    return facts


def resource_rows(row):
    rid = row["id"].lower()
    rows = {("ResourceRow", rid): resource_values(row)}
    for kind, target, address in network_facts(row):
        rows["AzureNetworkRow", f"{rid}/{kind}/{target}" + ("@" + address if address else "")] = {
            "resourceId": rid, "kind": kind, "target": target, "resolvedAddress": address}
    return rows


# Calculations: samples

def flow_rows(env, inventory=None):
    payload, meta = env["payload"], env.get("meta") or {}
    flow = at(payload, "flow")
    if not isinstance(flow, dict):
        return {}
    time = time_text(flow["time"] if isinstance(flow.get("time"), str) else at(payload, "time"))
    verdict = text(flow, "verdict")
    if time is None or verdict is None:
        return {}
    # Orient known replies consistently with the request. Unknown direction keeps wire order.
    reply = at(flow, "is_reply")
    transport = next((p for p in ("TCP", "UDP", "SCTP") if isinstance(at(flow, "l4", p), dict)), None)

    def port(end):
        value = at(flow, "l4", transport, end + "_port")
        return value if type(value) is int and 0 <= value <= 65535 else None

    src_end, dst_end, names = (("destination", "source", "source_names") if reply is True
                               else ("source", "destination", "destination_names"))
    src, dst = at(flow, src_end), at(flow, dst_end)
    cluster = text(src, "cluster_name") if isinstance(at(src, "cluster_name"), str) else text(dst, "cluster_name")
    cluster = filled(cluster) or filled(text(meta, "cluster"))
    if cluster is None:
        return {}
    def pod_uid(end, endpoint):
        if inventory is None or filled(text(endpoint, "cluster_name")) not in (None, cluster):
            return None
        return inventory.pod_uid(cluster, endpoint, text(flow, "IP", end), time, env["capturedAt"])

    first_name = items(at(flow, names))
    key = filled(text(flow, "uuid")) or env["key"]
    return {("FlowRow", key): {
        "time": time, "cluster": cluster, "verdict": verdict,
        "isReply": reply if type(reply) is bool else None, "trafficDirection": text(flow, "traffic_direction"),
        "observationPoint": text(flow, "trace_observation_point"), "transport": transport,
        "srcPort": port(src_end), "dstPort": port(dst_end),
        "srcUid": pod_uid(src_end, src), "dstUid": pod_uid(dst_end, dst),
        "srcNamespace": filled(text(src, "namespace")), "srcPod": filled(text(src, "pod_name")),
        "dstNamespace": filled(text(dst, "namespace")), "dstPod": filled(text(dst, "pod_name")),
        "dstAddress": filled(text(flow, "IP", dst_end)), "dstName": host_of(first_name[0]) if first_name else None}}


def metric_rows(env):
    """One row per datapoint with an average (else a total), keyed by resource, metric, series and time."""
    rid = text(env.get("meta"), "resourceId")
    rows = {}
    for m in items(at(env["payload"], "value")) if rid is not None else []:
        name = text(m, "name", "value")
        for s in items(at(m, "timeseries")) if name is not None else []:
            series = ",".join(str(at(d, "value")) for d in items(at(s, "metadatavalues")))
            for d in items(at(s, "data")):
                time = time_text(at(d, "timeStamp"))
                value = at(d, "average") if at(d, "average") is not None else at(d, "total")
                if time is not None and number(value):
                    rows["ResourceMetricRow", f"{rid.lower()}/{name}/{series}/{time}"] = {
                        "time": time, "resourceId": rid, "metric": name, "value": value}
    return rows


# Calculations: native envelope to owned rows

def observations(env, inventory=None):
    """[(owner, rows)] of a native envelope: the rows each object it describes gives now. An owner of None
    marks samples, which are never withdrawn."""
    source = env.get("source")
    if source == "arg":
        row, query = env.get("payload"), text(env.get("meta"), "query") or ""
        if query.endswith("changes"):
            gone = text(row, "properties", "targetResourceId")
            return [("arg/" + gone.lower(), {})] if text(row, "properties", "changeType") == "Delete" and gone else []
        if any(text(row, f) is None for f in ("id", "name", "type")):
            return []
        return [("arg/" + row["id"].lower(), resource_rows(row))]
    if source == "hubble":
        return [(None, flow_rows(env, inventory))]
    if source == "azure-metrics":
        return [(None, metric_rows(env))]
    return []


def losses(env):
    """Loss is a RecordAdapter control, not a value row. Preserve unknown counts separately."""
    if env.get("source") == "sattle-forwarder":
        event = text(env, "payload", "event")
        if event in ("watch-expired", "watch-error", "relist-failed", "hubble-reconnect", "poll-failed"):
            path = text(env, "payload", "path")
            kind = LIST_KINDS.get(path)
            row = {"Pod": "PodRow", "Deployment": "DeploymentRow", "Service": "ServiceRow",
                   "Node": "NodeRow", "EndpointSlice": "EndpointRow"}.get(kind, "KubernetesLinkRow")
            if event == "hubble-reconnect":
                row = "FlowRow"
            if event == "poll-failed":
                row = "ResourceRow" if text(env, "payload", "poll") == "resource-graph" else "ResourceMetricRow"
            mark = envelope(env, row, "gap/" + env["key"], {"lost": 0, "reason": event})
            mark["meta"].update(path=path, cluster=text(env, "meta", "cluster"), countKnown=False)
            return [mark]
    if env.get("source") == "sattle-forwarder" and text(env, "payload", "event") == "dropped":
        # The mixed queue does not identify affected record types. Mark potential
        # flow loss with an unknown flow count, keeping the actual envelope count apart.
        payload = env["payload"]
        out = envelope(env, "FlowRow", "lost/" + env["key"], {"lost": 0, "reason": "forwarderDropped"})
        out["meta"]["countKnown"] = False
        out["meta"].update({k: payload[k] for k in ("count", "from", "to", "reason") if k in payload})
        return [out]
    if env.get("source") != "hubble" or at(env["payload"], "lost_events") is None:
        return []
    n = at(env["payload"], "lost_events", "num_events_lost")
    if isinstance(n, str) and len(n) <= 19 and n.isascii() and n.isdigit():
        n = int(n)
    known = type(n) is int and 0 <= n <= 2**63 - 1
    time = time_text(at(env["payload"], "time"))
    data = {"lost": n if known else 0, **({"time": time} if time else {})}
    if not known:
        data["reason"] = "unknownLossCount"
    mark = envelope(env, "FlowRow", "lost/" + env["key"], data)
    mark["meta"]["countKnown"] = known
    return [mark]


def envelope(native, row_type, key, payload):
    return {"v": 1, "source": "records:" + row_type, "capturedAt": native["capturedAt"], "key": row_type + "/" + key,
            "meta": {"source": "capture:" + native["source"], "position": native["capturedAt"]}, "payload": payload}


def changes(native, before, now):
    """Records that turn the rows `before` into the rows `now`."""
    out = [envelope(native, t, k, {"key": k, "values": v}) for (t, k), v in now.items() if before.get((t, k)) != v]
    return out + [envelope(native, t, k, {"key": k, "deleted": True}) for t, k in before if (t, k) not in now]


# Only the forwarder's unfiltered, cluster-wide paths certify absence.
LIST_KINDS = {
    "/api/v1/namespaces": "Namespace", "/api/v1/nodes": "Node",
    "/api/v1/pods": "Pod", "/api/v1/services": "Service",
    "/apis/apps/v1/deployments": "Deployment", "/apis/apps/v1/replicasets": "ReplicaSet",
    "/apis/apps/v1/statefulsets": "StatefulSet", "/apis/apps/v1/daemonsets": "DaemonSet",
    "/apis/batch/v1/jobs": "Job", "/apis/batch/v1/cronjobs": "CronJob",
    "/apis/discovery.k8s.io/v1/endpointslices": "EndpointSlice",
}


class KubernetesInventory:
    """Buffer a marked relist until its membership is known. Keep streams and kinds independent."""

    def __init__(self):
        self.pending = {}
        self.live = {}       # (cluster, kind) -> {uid: (namespace, name)}
        self.occupant = {}   # (cluster, kind, namespace, name) -> uid
        self.rows = {}
        self.labels = {}
        self.cluster = None  # legacy forwarder markers only carried cluster on process start
        self.starting = set()
        self.completed = {}
        self.watch_versions = {}
        self.latest = {}
        self.list_versions = {}
        self.retired = set()  # a Kubernetes UID cannot be reused in this capture
        self.pods = {}       # (cluster, uid) -> (binding observed since, addresses)
        self.gaps = set()
        self.tied = ()

    def pod_uid(self, cluster, endpoint, address, time, captured):
        """Current binding only. No backdating across replacement, missing coverage or an IP change."""
        scope = (cluster, "Pod")
        slot = cluster, text(endpoint, "namespace"), text(endpoint, "pod_name")
        if scope in self.pending or scope in self.gaps or slot in self.tied or cluster in self.tied or None in self.tied:
            return None
        uid = self.occupant.get((*scope, *slot[1:]))
        if uid:
            since, ips = self.pods[cluster, uid]
            if ip(address) in ips and since <= event_order(time) <= event_order(captured):
                return uid
        return None

    def older(self, scope, version, slot=None):
        if not version or not version.isascii() or not version.isdecimal():
            return False
        digits = version.lstrip("0") or "0"
        current = len(digits), digits
        if slot is None:
            return current < self.latest.get(scope, current)
        if current < max(self.list_versions.get(scope, current), self.latest.get(slot, current)):
            return True
        self.latest[slot] = current
        self.latest[scope] = max(self.latest.get(scope, current), current)
        return False

    def apply(self, env, scope, removed, objects):
        cluster, kind = scope
        live = self.live.setdefault(scope, {})
        before = {}
        out = []

        def set_labels(ns, uid, entry):
            if kind not in CONTROLLERS and kind not in ("Service", "Pod"):
                return
            group = (cluster, ns)
            labels = self.labels.setdefault(group, {})
            if group not in before:
                before[group] = selects(group, labels.values())
            if entry is None:
                labels.pop(uid, None)
            else:
                labels[uid] = entry

        # Never resurrect an old generation or allow a malformed UID move to sweep another slot.
        for uid, obj in objects.items():
            slot = (text(obj, "metadata", "namespace") or "", obj["metadata"]["name"])
            if (*scope, uid) in self.retired or (uid in live and live[uid] != slot):
                return []

        # Remove all stale contributions first, including owner links and endpoint rows.
        for uid in sorted(removed):
            self.retired.add((*scope, uid))
            if kind == "Pod":
                self.pods.pop((cluster, uid), None)
            slot = live.pop(uid, None)
            if slot is not None:
                self.occupant.pop((*scope, *slot), None)
                set_labels(slot[0], uid, None)
                out += changes(env, self.rows.pop((*scope, uid), {}), {})
        for uid, obj in objects.items():
            slot = (text(obj, "metadata", "namespace") or "", obj["metadata"]["name"])
            live[uid] = slot
            self.occupant[(*scope, *slot)] = uid
            if kind == "Pod":
                addresses = {ip(text(a, "ip")) for a in items(at(obj, "status", "podIPs"))}
                addresses.add(ip(text(obj, "status", "podIP")))
                addresses.discard(None)
                since = event_order(env["capturedAt"])
                previous = self.pods.get((cluster, uid))
                if previous and previous[1] == addresses and scope not in self.gaps:
                    since = previous[0]
                self.pods[cluster, uid] = since, addresses
            now = kubernetes_rows(cluster, kind, obj)
            out += changes(env, self.rows.get((*scope, uid), {}), now)
            self.rows[(*scope, uid)] = now
            label = labelled(cluster, kind, False, obj)
            if label:
                set_labels(slot[0], uid, label[2])
        for group, old in before.items():
            out += changes(env, old, selects(group, self.labels[group].values()))
        if text(env, "payload", "event") == "relist-end":
            self.gaps.discard(scope)
        return out

    def interrupt(self, cluster=None, kind=None):
        for scope in self.live.keys() | self.pending.keys():
            if (not cluster or scope[0] == cluster) and (not kind or scope[1] == kind):
                self.gaps.add(scope)
                self.pending.pop(scope, None)
        self.starting.clear()

    def step(self, env):
        source, data, meta = env["source"], env.get("payload"), env.get("meta")
        cluster = filled(text(meta, "cluster"))
        if source == "sattle-forwarder":
            event, path = text(data, "event"), text(data, "path")
            if event in ("start", "stop", "dropped"):
                # In pre-fix captures the first relist starts precede the process marker.
                starts = self.starting.copy()
                self.interrupt()
                if event != "dropped":
                    self.cluster = filled(text(data, "cluster")) if event == "start" else None
                if event == "start" and self.cluster:
                    for initial in starts:
                        self.pending[self.cluster, initial] = ("start", {}, True)
                return []
            kind = LIST_KINDS.get(path)
            if kind and not cluster and event == "relist-start" and text(data, "reason") == "start":
                self.starting.add(kind)
                if not self.cluster:
                    return []
            cluster = cluster or filled(text(data, "cluster")) or self.cluster
            if not kind or not cluster:
                if event in ("watch-expired", "watch-error", "relist-failed", "relist-end", "relist-start"):
                    self.interrupt(cluster, kind)
                return []
            scope = (cluster, kind)
            if event == "relist-start":
                incomplete = scope in self.gaps
                self.gaps.add(scope)
                self.pending.pop(scope, None)
                if text(data, "reason") in ("start", "expired"):
                    self.pending[scope] = (data["reason"], {}, incomplete)
            elif event in ("relist-failed", "watch-expired", "watch-error"):
                self.gaps.add(scope)
                self.pending.pop(scope, None)
            elif event == "relist-end" and scope in self.pending:
                reason, entries, incomplete = self.pending.pop(scope)
                count, version = at(data, "count"), filled(text(data, "resourceVersion"))
                if (type(count) is not int or count != len(entries) or not version
                        or text(data, "reason") != reason or at(data, "continue") or at(data, "remainingItemCount")
                        or any(rv != version for rv, obj, key in entries.values())):
                    return []
                # A retry can have a different outer sequence number. Never reapply an
                # earlier snapshot over a subsequent watch change.
                receipt = scope, version
                objects = {uid: obj for uid, (_, obj, _) in entries.items()}
                digest = hashlib.sha256(json.dumps(objects, sort_keys=True).encode()).digest()
                if receipt in self.completed:
                    if self.completed[receipt] != digest:
                        raise ValueError("conflicting Kubernetes list version")
                    if not incomplete:
                        self.gaps.discard(scope)
                    return []
                slots = {(text(obj, "metadata", "namespace") or "", obj["metadata"]["name"])
                         for obj in objects.values()}
                if len(slots) != count or self.older(scope, version):
                    return []
                records = self.apply(env, scope, self.live.get(scope, {}).keys() - objects.keys(), objects)
                if scope not in self.gaps:
                    self.completed[receipt] = digest
                    if version.isascii() and version.isdecimal():
                        digits = version.lstrip("0") or "0"
                        self.list_versions[scope] = self.latest[scope] = len(digits), digits
                    if not records:
                        records.append(envelope(env, "KubernetesLinkRow", "complete/" + env["key"], {}))
                for record in records:
                    uid = (text(record, "payload", "key") or "").removeprefix(cluster + "/").split("/", 1)[0]
                    if uid in entries and record["source"] != "records:SelectsRow":
                        record["meta"].update(sourceId=entries[uid][2],
                                              resourceVersion=text(objects[uid], "metadata", "resourceVersion"))
                    record["meta"].update(cluster=cluster, path=path)
                return records
            return []

        seen = kubernetes_object(env)
        path = text(meta, "path")
        scope = (cluster, LIST_KINDS.get(path))
        if source == "kubernetes-list" and (scope in self.pending or at(meta, "relist") is not None):
            if scope not in self.pending:
                return []  # missing start or interrupted snapshot
            reason, entries, _ = self.pending[scope]
            if (not seen or seen[1] != scope[1] or text(meta, "relist") != reason
                    or at(meta, "list", "continue") or at(meta, "list", "remainingItemCount")):
                self.pending.pop(scope)
                return []
            item = text(meta, "list", "resourceVersion"), data, env["key"]
            uid = data["metadata"]["uid"]
            if uid in entries and entries[uid][:2] != item[:2]:
                self.pending.pop(scope)
            else:
                entries[uid] = item
            return []
        if not seen:
            return []
        cluster, kind, deleted, obj = seen
        scope = (cluster, kind)
        uid = obj["metadata"]["uid"]
        slot = (text(obj, "metadata", "namespace") or "", obj["metadata"]["name"])
        rv = text(obj, "metadata", "resourceVersion")
        if source == "kubernetes-watch" and rv:
            identity = scope, uid, rv
            value = hashlib.sha256(json.dumps([deleted, obj], sort_keys=True).encode()).digest()
            if identity in self.watch_versions:
                if self.watch_versions[identity] != value:
                    raise ValueError("conflicting Kubernetes watch version")
                return []
            self.watch_versions[identity] = value
            if self.older(scope, rv, (*scope, *slot)):
                return []
        self.pending.pop(scope, None)  # never overwrite a newer watch with an unfinished list
        if deleted:
            return self.apply(env, scope, {uid}, {})
        old = self.occupant.get((*scope, *slot))
        return self.apply(env, scope, {old} if old and old != uid else set(), {uid: obj})


def resource_updates(env, name, now, held, clusters):
    group = text(env, "payload", "properties", "nodeResourceGroup")
    sub = text(env, "payload", "subscriptionId")
    old = clusters.pop(name, None)
    if group and sub and (text(env, "payload", "type") or "").lower() == "microsoft.containerservice/managedclusters":
        clusters[name] = sub.lower(), group.lower()
    changed = {old, clusters.get(name)} - {None}
    updates = {name: now}
    if changed:
        for other, rows in held.items():
            if other != name and other.startswith("arg/"):
                values = rows["ResourceRow", other[4:]]
                scope = (values["subscriptionId"] or "").lower(), (values["resourceGroup"] or "").lower()
                if scope in changed:
                    updates[other] = rows.copy()
    for key, rows in updates.items():
        if rows:
            row = "ResourceRow", key[4:]
            values = rows[row]
            if values["type"].lower() not in ("microsoft.network/privateendpoints", "microsoft.apimanagement/service/backends"):
                scope = (values["subscriptionId"] or "").lower(), (values["resourceGroup"] or "").lower()
                parents = [k[4:] for k, group in clusters.items() if group == scope and k != key]
                rows[row] = {**values, "parentId": parents[0] if len(parents) == 1 else None}
        yield key, rows


def convert(envelopes, ambiguous=None):
    """(native envelope, its records) for native envelopes in capture order. The rows each owner gives and the
    labels of each namespace are local to this fold."""
    held = {}
    clusters = {}
    inventory = KubernetesInventory()
    last_sequence = {}
    delivered = {}
    last_change = None
    changed_keys = set()
    flow_keys = {}
    for original in envelopes:
        env = original
        gap = []
        if env.get("source") == "eventhub:sattle-ingest":
            partition = filled(text(env, "meta", "partitionId"))
            seq = at(env, "meta", "sequenceNumber")
            stream = text(env, "meta", "namespace"), partition
            previous = last_sequence.get(stream)
            valid = partition is not None and type(seq) is int and seq >= 0
            if valid:
                body_hash = hashlib.sha256(json.dumps(env.get("payload"), sort_keys=True).encode()).digest()
                if (stream, seq) in delivered:
                    if delivered[stream, seq] != body_hash:
                        raise ValueError("conflicting broker sequence")
                    yield original, []
                    continue
                delivered[stream, seq] = body_hash
            if not valid or previous is not None and seq != previous + 1:
                inventory.interrupt()
                mark = envelope(env, "FlowRow", "gap/" + env["key"], {"lost": 0, "reason": "sequenceGap"})
                mark["meta"].update(countKnown=False, previous=previous, partitionId=partition, sequenceNumber=seq)
                gap.append(mark)
            if valid and (previous is None or seq > previous):
                last_sequence[stream] = seq
            else:
                env = {**env, "payload": None}
            body = env.get("payload")
            # Only the forwarder supplies cluster-qualified Kubernetes observations here.
            # Do not import duplicate copies of direct metric, inventory or Hubble streams.
            if at(body, "v") == 1 and text(body, "source") in (
                    "kubernetes-list", "kubernetes-watch", "sattle-forwarder"):
                env = {**body, "capturedAt": original["capturedAt"]}
        out = []
        if env.get("source") in ("kubernetes-list", "kubernetes-watch", "sattle-forwarder"):
            out = inventory.step(env)
            if out:
                # RecordAdapter versions keyed values by capturedAt. A hub batch can
                # have one physical timestamp for several successive state changes.
                observed = event_order(env["capturedAt"])
                keys = {r["key"] for r in out}
                if last_change is not None and (observed < last_change or
                                                observed == last_change and keys & changed_keys):
                    observed = last_change[0] + timedelta(microseconds=1), 0
                    for record in out:
                        record["capturedAt"] = iso(observed[0])
                if observed != last_change:
                    changed_keys.clear()
                changed_keys.update(keys)
                last_change = observed
        if env.get("source") == "hubble" and at(env, "payload", "flow") is not None:
            # Compare source contents, not redelivery time or a later identity mapping.
            key = text(env, "payload", "flow", "uuid") or env["key"]
            value = hashlib.sha256(json.dumps(env["payload"]["flow"], sort_keys=True).encode()).digest()
            if key in flow_keys:
                if flow_keys[key] != value:
                    raise ValueError("conflicting Hubble observations for one delivery key")
                yield original, []
                continue
            flow_keys[key] = value
        inventory.tied = ambiguous.get(id(original), ()) if ambiguous else ()
        updates = observations(env, inventory)
        if env.get("source") == "arg" and updates:
            updates = resource_updates(env, *updates[0], held, clusters)
        for name, now in updates:
            out += changes(env, held.get(name, {}), now)
            if name is not None and now:
                held[name] = now
            elif name is not None:
                held.pop(name, None)
        records = gap + out + losses(env)
        if records:
            source = env.get("source")
            obj = at(env, "payload", "object") if source == "kubernetes-watch" else env.get("payload")
            version = text(obj, "metadata", "resourceVersion")
            listing = (text(env, "payload", "resourceVersion") if text(env, "payload", "event") == "relist-end"
                       else text(env, "meta", "list", "resourceVersion"))
            group = digest([original["source"], original["key"], original.get("seq"), original["capturedAt"],
                            original.get("meta"), env.get("key"), listing])
            for index, record in enumerate(records):
                meta = record["meta"]
                meta.update(receiptGroup=group, index=index, size=len(records))
                meta.setdefault("sourceId", env.get("key"))
                meta["sourceVersion"] = meta.get("resourceVersion", version or listing)
                if listing:
                    meta["listVersion"] = listing
                if original is not env:
                    meta.update(deliveryId=original["key"], partitionId=partition, sequenceNumber=seq)
        yield original, records


def capture_order(line):
    env = line.envelope
    owns_group = (env["source"] == "arg" and (text(env, "payload", "type") or "").lower()
                  == "microsoft.containerservice/managedclusters" and text(env, "payload", "properties", "nodeResourceGroup"))
    return event_order(env["capturedAt"]), not owns_group, str(line.path), env.get("seq", 0)


# Actions

def read(capture):
    return [Line(p.relative_to(capture), json.loads(raw)) for p in sorted(capture.rglob("*.ndjson"))
            for raw in p.read_text(encoding="utf-8").splitlines() if raw.strip()]


def main(argv):
    parser = ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("capture", type=Path)
    parser.add_argument("out", type=Path)
    a = parser.parse_args(argv)
    capture, out = a.capture, a.out
    lines = sorted(read(capture), key=capture_order)
    mutations = {}
    for line in lines:
        env = line.envelope
        if env["source"] == "eventhub:sattle-ingest" and isinstance(env.get("payload"), dict):
            env = env["payload"]
        seen = kubernetes_object(env) if env.get("source") in ("kubernetes-list", "kubernetes-watch") else None
        if seen and seen[1] == "Pod":
            slot = seen[0], text(seen[3], "metadata", "namespace"), text(seen[3], "metadata", "name")
        elif env.get("source") == "sattle-forwarder" and text(env, "payload", "event") in (
                "start", "stop", "dropped", "relist-end", "relist-start", "watch-expired", "watch-error"):
            if LIST_KINDS.get(text(env, "payload", "path")) not in ("Pod", None):
                continue
            slot = text(env, "meta", "cluster")
        else:
            continue
        mutations.setdefault(event_order(line.envelope["capturedAt"]), []).append((line.path, slot))
    ambiguous = {}
    for line in lines:
        if line.envelope["source"] == "hubble":
            tied = mutations.get(event_order(line.envelope["capturedAt"]), ())
            if tied:
                ambiguous[id(line.envelope)] = {slot for path, slot in tied if path != line.path}
    order_partitions(lines)
    files = {f.relative_to(capture): [] for f in capture.rglob("*.ndjson")}
    for line, (_, records) in zip(lines, convert((line.envelope for line in lines), ambiguous)):
        records.sort(key=lambda row: row["source"])
        for i, record in enumerate(records):
            record["meta"]["index"] = i
        files[line.path] += records
    for path, records in files.items():
        (out / path).parent.mkdir(parents=True, exist_ok=True)
        (out / path).write_text("".join(compact(r) + "\n" for r in records), encoding="utf-8")


def order_partitions(lines):
    # The native broker order is authoritative within a captured partition.
    # Preserve the positions of independent streams, including direct Hubble data.
    partitions = {}
    for index, line in enumerate(lines):
        env = line.envelope
        if env.get("source") == "eventhub:sattle-ingest" and type(at(env, "meta", "sequenceNumber")) is int:
            partitions.setdefault(text(env, "meta", "partitionId"), []).append(index)
    for indices in partitions.values():
        ordered = sorted((lines[i] for i in indices), key=lambda line: line.envelope["meta"]["sequenceNumber"])
        for index, line in zip(indices, ordered):
            lines[index] = line


if __name__ == "__main__":
    main(sys.argv[1:])
