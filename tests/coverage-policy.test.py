import importlib.util
import pathlib
import tempfile
import unittest

path = pathlib.Path(__file__).resolve().parents[1] / 'scripts/quality/coverage.py'
spec = importlib.util.spec_from_file_location('quality_coverage', path)
coverage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(coverage)


class CoveragePolicyTests(unittest.TestCase):
    def test_missing_or_insufficient_measured_module_blocks(self):
        for measured in [{}, {'critical.ts': {'lines': 0}}]:
            with self.assertRaises(ValueError):
                coverage.check(measured, {'critical.ts': 90})
        coverage.check({'critical.ts': {'lines': 95}}, {'critical.ts': 90})

    def test_empty_collection_blocks(self):
        with self.assertRaises(ValueError):
            coverage.summarize({})

    def test_duplicate_line_hits_do_not_inflate_denominators(self):
        with tempfile.TemporaryDirectory() as root:
            for directory, hits in [('suite-a', [1, 0]), ('suite-b', [0, 1]), ('duplicate', [1, 0])]:
                target = pathlib.Path(root) / directory
                target.mkdir()
                lines = ''.join(f'<line number="{number}" hits="{hit}"/>' for number, hit in enumerate(hits, 1))
                (target / 'coverage.cobertura.xml').write_text(
                    '<coverage><packages><package><classes><class filename="BurgerHouse.Domain/critical.cs"><lines>'
                    + lines + '</lines></class></classes></package></packages></coverage>')
            measured = coverage.summarize(coverage.backend(root))
            self.assertEqual(measured['backend/BurgerHouse.Domain/critical.cs'],
                             {'covered': 2, 'total': 2, 'lines': 100.0})


if __name__ == '__main__':
    unittest.main()
