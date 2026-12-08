import assert from "node:assert/strict";
import test from "node:test";

const { ipPublico, validarUrlAudio } = await import("../backend/src/http/safeMedia.ts");

test("aceita HTTPS em hostnames, sem permitir IPs nem esquemas locais", () => {
  assert.equal(validarUrlAudio("https://media.example.com/a.ogg").hostname, "media.example.com");
  for (const url of ["http://media.example.com/a.ogg", "https://127.0.0.1/a", "https://localhost/a", "https://[::1]/a", "https://user@media.example.com/a"]) {
    assert.throws(() => validarUrlAudio(url));
  }
});

test("bloqueia endereços IPv4 e IPv6 privados ou reservados", () => {
  for (const ip of ["127.0.0.1", "10.0.0.2", "172.20.0.1", "192.168.1.1", "169.254.169.254", "224.0.0.1", "::1", "fc00::1", "fe80::1", "2001:db8::1", "3fff::1"]) {
    assert.equal(ipPublico(ip), false, ip);
  }
  assert.equal(ipPublico("8.8.8.8"), true);
  assert.equal(ipPublico("2606:4700:4700::1111"), true);
});
