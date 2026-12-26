"""Python 3.10+ | VJ System v0.1.0 | localhost only."""
import argparse
import socket
import struct
import time


def field(text):
    raw = text.encode("ascii") + b"\0"
    return raw + b"\0" * (-len(raw) % 4)


def receive(sock, timeout, target=None):
    header = field("/vj/state/mixer/crossfade") + field(",f")
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        sock.settimeout(max(0.01, deadline - time.monotonic()))
        packet, sender = sock.recvfrom(512)
        if sender[0] != "127.0.0.1" or len(packet) != len(header) + 4 or not packet.startswith(header):
            continue
        value = struct.unpack(">f", packet[-4:])[0]
        print(f"IN  crossfade = {value:.3f}", flush=True)
        if target is None or abs(value - target) < 0.001:
            return value
    raise TimeoutError()


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--cut", action="store_true")
    args.add_argument("--send", type=int, default=9000)
    args.add_argument("--listen", type=int, default=9001)
    options = args.parse_args()
    host = ("127.0.0.1", options.send)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.bind(("127.0.0.1", options.listen))
        if options.cut:
            sock.sendto(field("/vj/cmd/mixer/cut") + field(","), host)
            receive(sock, 3)
            return
        for value in (0.25, 0.75):
            packet = field("/vj/set/mixer/crossfade") + field(",f") + struct.pack(">f", value)
            sock.sendto(packet, host)
            try:
                receive(sock, 2, value)
            except TimeoutError:
                if value == 0.75:
                    raise
            time.sleep(0.4)
        print("Move the on-screen fader within 15 seconds.", flush=True)
        receive(sock, 15)


if __name__ == "__main__":
    try:
        main()
    except TimeoutError:
        raise SystemExit("No feedback. Check OSC IN/OUT, then move the fader.")
    except OSError as error:
        raise SystemExit(f"UDP port error: {error}")
    except KeyboardInterrupt:
        pass
