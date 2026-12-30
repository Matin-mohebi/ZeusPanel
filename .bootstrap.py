import hashlib, io, pathlib, shutil, subprocess, urllib.request, zipfile

url = "https://www.kimi.ai/apiv2-files/sign-obj/kimi-fs%2Ffiles%2Fblob%2F0d751ef1b2012d2730e94284e1517d2e6512daac369e7b8f7870dfd49da9497e?filename=zeuspanel-v1.0.0-source.zip&sig=kbb0-7HLnaWHIw-uJG0QLeUxKCc9RKuVxR7pWb-eu94=&t=o"
data = urllib.request.urlopen(url, timeout=180).read()
assert hashlib.sha256(data).hexdigest() == "0d751ef1b2012d2730e94284e1517d2e6512daac369e7b8f7870dfd49da9497e"
with zipfile.ZipFile(io.BytesIO(data)) as z:
    z.extractall("/tmp/release")
root = pathlib.Path.cwd()
for item in (pathlib.Path("/tmp/release/ZeusPanel")).iterdir():
    dest = root / item.name
    if item.is_dir():
        shutil.copytree(item, dest, dirs_exist_ok=True)
    else:
        shutil.copy2(item, dest)
for p in [root / "upload-test.txt", root / ".bootstrap.py", root / ".github/workflows/bootstrap-source.yml"]:
    p.unlink(missing_ok=True)
subprocess.run(["pip", "install", "-q", "-r", "backend/requirements.txt"], check=True)
subprocess.run(["pytest", "-q", "backend/tests"], check=True)
subprocess.run(["npm", "ci", "--no-audit", "--no-fund"], cwd=root / "frontend", check=True)
subprocess.run(["npx", "vitest", "run"], cwd=root / "frontend", check=True)
subprocess.run(["npm", "run", "build"], cwd=root / "frontend", check=True)
def run(*args):
    subprocess.run(args, check=True)
run("git", "config", "user.name", "github-actions[bot]")
run("git", "config", "user.email", "github-actions[bot]@users.noreply.github.com")
run("git", "checkout", "--orphan", "release-main")
run("git", "add", "-A")
run("git", "commit", "-m", "feat: initial release of ZeusPanel v1.0.0")
run("git", "push", "--force", "origin", "release-main:main")
