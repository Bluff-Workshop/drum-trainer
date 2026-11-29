"""Run every end-to-end suite in web/test, one at a time. Needs Python Playwright. Run after `npm run build`."""
import pathlib, subprocess, sys
tests = sorted((pathlib.Path(__file__).resolve().parent.parent / 'test').glob('*_e2e.py'))
only = sys.argv[1:]
failed = [t.name for t in tests if (not only or t.name.split('_')[0] in only) and subprocess.run([sys.executable, t.name], cwd=t.parent, timeout=240).returncode]
print('FAILED: ' + ', '.join(failed) if failed else 'All end-to-end suites passed')
sys.exit(bool(failed))
