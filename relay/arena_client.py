#!/usr/bin/env python3
"""Send an authenticated, encrypted command to Arena Phone Agent over MQTT."""
import argparse
import base64
import json
import os
import re
import ssl
import sys
import threading
import time
import uuid
from urllib.parse import urlparse

import paho.mqtt.client as mqtt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM


def encrypt(key, device, direction, obj):
    nonce = os.urandom(12)
    aad = f"arena-phone-v1:{device}:{direction}".encode()
    body = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    return base64.b64encode(nonce + AESGCM(key).encrypt(nonce, body, aad))


def decrypt(key, device, direction, payload):
    if len(payload) > 300000:
        raise ValueError("message too large")
    raw = base64.b64decode(payload, validate=True)
    if len(raw) < 28:
        raise ValueError("message too short")
    aad = f"arena-phone-v1:{device}:{direction}".encode()
    return json.loads(AESGCM(key).decrypt(raw[:12], raw[12:], aad))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", required=True)
    parser.add_argument("--cmd", required=True)
    parser.add_argument("--broker", default="ssl://broker.hivemq.com:8883")
    args = parser.parse_args()
    key_hex = os.environ.get("ARENA_AGENT_KEY", "").strip()
    if not re.fullmatch(r"[0-9a-fA-F]{64}", key_hex):
        parser.error("set ARENA_AGENT_KEY to the 64-character hex key from the app")
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", args.device):
        parser.error("invalid DEVICE_ID")
    if len(args.cmd) > 4096:
        parser.error("command is too long")
    try:
        broker = urlparse(args.broker)
        if broker.scheme != "ssl" or not broker.hostname or broker.username or broker.password or broker.path or broker.query or broker.fragment:
            raise ValueError()
        port = broker.port or 8883
    except ValueError:
        parser.error("broker must be ssl://host:port")
    key = bytes.fromhex(key_hex)
    req_id = uuid.uuid4().hex
    topic = f"arena/phone/{args.device}"
    done = threading.Event()
    result = []
    client = mqtt.Client(client_id=f"arena-client-{uuid.uuid4().hex}", clean_session=True)
    client.tls_set(cert_reqs=ssl.CERT_REQUIRED)
    username = os.environ.get("ARENA_MQTT_USER", "")
    if username:
        client.username_pw_set(username, os.environ.get("ARENA_MQTT_PASSWORD", ""))

    def fail(message):
        result.append((False, message)); done.set()

    def on_connect(c, userdata, flags, rc):
        if rc:
            fail(f"MQTT connection refused: {rc}")
        else:
            rc, _ = c.subscribe(f"{topic}/resp", qos=1)
            if rc != mqtt.MQTT_ERR_SUCCESS:
                fail(f"MQTT subscribe failed: {rc}")

    def on_subscribe(c, userdata, mid, granted_qos):
        if not granted_qos or granted_qos[0] == 128:
            fail("MQTT subscription rejected")
            return
        payload = encrypt(key, args.device, "cmd", {"id": req_id, "ts": int(time.time()), "cmd": args.cmd})
        info = c.publish(f"{topic}/cmd", payload, qos=1, retain=False)
        if info.rc != mqtt.MQTT_ERR_SUCCESS:
            fail(f"MQTT publish failed: {info.rc}")

    def on_message(c, userdata, msg):
        if msg.retain or msg.topic != f"{topic}/resp":
            return
        try:
            obj = decrypt(key, args.device, "resp", msg.payload)
            if obj.get("id") == req_id and isinstance(obj.get("result"), str):
                result.append((True, obj["result"])); done.set()
        except Exception:
            pass

    client.on_connect = on_connect
    client.on_subscribe = on_subscribe
    client.on_message = on_message
    try:
        # Asynchronous connect keeps the entire operation within the 15-second wait.
        client.connect_async(broker.hostname, port, keepalive=30)
        client.loop_start()
        if not done.wait(15):
            print("No response within 15 seconds (check broker, key, device and agent).", file=sys.stderr)
            return 1
        ok, message = result[0]
        print(message, file=sys.stdout if ok else sys.stderr)
        return 0 if ok else 1
    except (OSError, ValueError) as exc:
        print(f"MQTT error: {exc}", file=sys.stderr)
        return 1
    finally:
        client.disconnect()
        client.loop_stop()


if __name__ == "__main__":
    sys.exit(main())
