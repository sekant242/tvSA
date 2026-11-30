import base64
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from arena_client import encrypt, decrypt


class ProtocolTests(unittest.TestCase):
    def setUp(self):
        self.key = bytes(range(32))
        self.obj = {"id": "a" * 32, "ts": 1234567890, "cmd": "files:/sdcard/тест"}

    def test_roundtrip_and_random_nonce(self):
        a = encrypt(self.key, "phone", "cmd", self.obj)
        b = encrypt(self.key, "phone", "cmd", self.obj)
        self.assertNotEqual(a, b)
        self.assertEqual(decrypt(self.key, "phone", "cmd", a), self.obj)

    def test_authentication_and_aad(self):
        payload = encrypt(self.key, "phone", "cmd", self.obj)
        for key, device, direction in [(bytes(32), "phone", "cmd"), (self.key, "other", "cmd"), (self.key, "phone", "resp")]:
            with self.assertRaises(Exception):
                decrypt(key, device, direction, payload)
        raw = bytearray(base64.b64decode(payload)); raw[-1] ^= 1
        with self.assertRaises(Exception):
            decrypt(self.key, "phone", "cmd", base64.b64encode(raw))

    def test_bad_payload(self):
        for payload in [b"bad base64!", base64.b64encode(b"short"), b"A" * 300001]:
            with self.assertRaises(Exception):
                decrypt(self.key, "phone", "cmd", payload)

class ClientFlowTests(unittest.TestCase):
    def test_subscribe_before_publish_and_match_encrypted_response(self):
        import contextlib
        import io
        from unittest.mock import patch
        import arena_client

        key = bytes(range(32))
        events = []

        class FakeClient:
            def __init__(self, *args, **kwargs):
                pass
            def tls_set(self, **kwargs):
                pass
            def connect_async(self, host, port, keepalive):
                events.append("connect")
            def loop_start(self):
                self.on_connect(self, None, {}, 0)
                self.on_subscribe(self, None, 1, [1])
            def subscribe(self, topic, qos):
                events.append("subscribe")
                self.response_topic = topic
                return 0, 1
            def publish(self, topic, payload, qos, retain):
                events.append("publish")
                request = decrypt(key, "phone", "cmd", payload)
                message = type("Message", (), {})()
                message.retain = False
                message.topic = self.response_topic
                message.payload = encrypt(key, "phone", "resp", {"id": request["id"], "result": "pong"})
                self.on_message(self, None, message)
                return type("Info", (), {"rc": 0})()
            def disconnect(self):
                pass
            def loop_stop(self):
                pass

        out = io.StringIO()
        with patch.object(arena_client.mqtt, "Client", FakeClient), \
             patch.dict(os.environ, {"ARENA_AGENT_KEY": key.hex()}, clear=True), \
             patch.object(sys, "argv", ["arena_client.py", "--device", "phone", "--cmd", "ping"]), \
             contextlib.redirect_stdout(out):
            self.assertEqual(arena_client.main(), 0)
        self.assertEqual(events, ["connect", "subscribe", "publish"])
        self.assertEqual(out.getvalue().strip(), "pong")


if __name__ == "__main__":
    unittest.main()
