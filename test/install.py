import io
from unittest import TestCase
from unittest.mock import Mock, patch

case = TestCase()
assert re.fullmatch("[0-9a-f]{40}", ONECLICK_BLOB)
assert re.fullmatch("[0-9a-f]{64}", ONECLICK_SHA256)
assert ONECLICK_URL == f"https://api.github.com/repos/dsh-awesome/dsh-oneclick/git/blobs/{ONECLICK_BLOB}"
fixture = b"test installer"
ONECLICK_SHA256 = hashlib.sha256(fixture).hexdigest()


def download(request, timeout, final_url=ONECLICK_URL):
    assert request.full_url == ONECLICK_URL and 0 < timeout < 15
    assert request.get_header("Accept") == "application/vnd.github.raw+json"
    response = io.BytesIO(fixture)
    response.status = 200
    response.geturl = lambda: final_url
    return response


with tempfile.TemporaryDirectory() as tmp:
    CADDY = Path(tmp) / "Caddyfile"
    CADDY_UNIT = Path(tmp) / "caddy.service"
    CADDY_RUNTIME_UNIT = Path(tmp) / "runtime.service"
    CADDY_MASK = Path(tmp) / "masked"
    sys.platform = "linux"
    is_dir, is_file = Path.is_dir, Path.is_file
    Path.is_dir = lambda p: str(p) == "/run/systemd/system" or is_dir(p)
    Path.is_file = lambda p: str(p) == "/etc/debian_version" or is_file(p)
    os.uname = Mock(return_value=Mock(machine="aarch64"))
    os.geteuid = Mock(return_value=0)
    shutil.which = Mock(return_value=None)
    command = Mock(return_value=None)
    runtime = Mock(return_value=None)
    subprocess.run = Mock(return_value=Mock(returncode=0))
    urllib.request.urlopen = Mock(side_effect=download)
    absent = snapshot("sites")
    assert absent["state"] == "absent" and absent["installBlocker"] is None
    with patch.object(sys, "platform", "darwin"), case.assertRaisesRegex(Error, "installUnsupported"):
        install_caddy()
    with patch.object(os, "geteuid", return_value=1000), case.assertRaisesRegex(Error, "installPermission"):
        assert snapshot("sites")["installBlocker"] == "installPermission"
        install_caddy()
    with patch.object(shutil, "which", return_value="/usr/bin/caddy"), case.assertRaisesRegex(Error, "installConflict"):
        install_caddy()
    command.return_value = "/custom/caddy.service"
    with case.assertRaisesRegex(Error, "installConflict"):
        install_caddy()
    command.return_value = None
    with case.assertRaisesRegex(Error, "installConflict"):
        runtime.return_value = {"apps": {}}
        install_caddy()
    runtime.return_value = None
    CADDY.symlink_to(Path(tmp) / "missing")
    with case.assertRaisesRegex(Error, "installConflict"):
        install_caddy()
    CADDY.unlink()
    CADDY.mkdir()
    assert snapshot("sites")["installBlocker"] == "installConflict"
    CADDY.rmdir()
    CADDY_UNIT.symlink_to("/dev/null")
    assert snapshot("sites")["installBlocker"] == "installConflict"
    CADDY_MASK.touch()
    assert snapshot("sites") == absent
    CADDY_RUNTIME_UNIT.symlink_to("/dev/null")
    assert snapshot("sites")["installBlocker"] == "installConflict"
    CADDY_RUNTIME_UNIT.unlink()
    CADDY_UNIT.unlink()
    CADDY_MASK.unlink()
    urllib.request.urlopen.assert_not_called()

    with patch.object(urllib.request, "urlopen", side_effect=OSError("private")), \
            case.assertRaisesRegex(Error, "oneclickDownload"):
        install_caddy()
    def redirected(request, timeout):
        return download(request, timeout, "https://other.example.org/")

    with patch.object(urllib.request, "urlopen", side_effect=redirected), case.assertRaisesRegex(Error, "oneclickDownload"):
        install_caddy()
    with patch.dict(globals(), ONECLICK_SHA256="0" * 64), case.assertRaisesRegex(Error, "oneclickIntegrity"):
        install_caddy()
    subprocess.run.assert_not_called()

    with case.assertRaisesRegex(Error, "installCheck"):
        install_caddy()
    assert subprocess.run.call_args.kwargs["input"] == fixture
    subprocess.run.return_value.returncode = 1
    with case.assertRaisesRegex(Error, "installFailed"):
        install_caddy()
    CADDY.write_text("private configuration")

    def install_script(*args, **kwargs):
        global installed
        installed = True
        return Mock(returncode=0)

    def command(*args, **kwargs):
        if args == ("systemctl", "show", "caddy", "-p", "FragmentPath", "--value"):
            return fragment
        if installed:
            return {"caddy": "v2", "systemctl": "active"}[args[0]]

    def runtime():
        return {"apps": {}} if installed else None

    subprocess.run = Mock(side_effect=install_script)
    for removed in (False, True):
        installed = False
        if removed:
            CADDY_UNIT.symlink_to("/dev/null")
            CADDY_MASK.touch()
        fragment = str(CADDY_UNIT) if removed else ""
        assert snapshot("sites") == absent
        assert install_caddy() == {"ok": True}
        assert CADDY.read_text() == "private configuration"
