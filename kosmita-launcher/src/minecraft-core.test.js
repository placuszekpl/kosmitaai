const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const core = require("./minecraft-core");

test("accepts official-style version ids and rejects path traversal", () => {
  assert.equal(core.assertVersionId("1.21.1"), "1.21.1");
  assert.throws(() => core.assertVersionId("../outside"));
  assert.throws(() => core.assertVersionId(""));
});

test("creates an isolated instance layout without touching other game folders", () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "kosmita-launcher-test-"));
  try {
    const instance = core.createInstanceDirectory(temp, "test-profile");
    assert.equal(fs.existsSync(instance.gameDir), true);
    assert.equal(fs.existsSync(instance.modsDir), true);
    assert.equal(fs.existsSync(path.join(instance.path, "logs")), true);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("requires an absolute user data path", () => {
  assert.throws(() => core.getInstancesRoot("relative/path"));
});
