"""Merge measured line hits; never add overlapping report denominators."""
import argparse
import json
import pathlib
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[2]


def lcov(path, prefix=''):
    files = {}
    current = None
    for line in path.read_text(encoding='utf-8').splitlines():
        if line.startswith('SF:'):
            current = prefix + line[3:].replace('\\', '/')
            files.setdefault(current, {})
        elif line.startswith('DA:') and current:
            number, hits, *_ = line[3:].split(',')
            files[current][int(number)] = int(hits)
    return files


def backend(directory):
    files = {}
    for path in pathlib.Path(directory).rglob('coverage.cobertura.xml'):
        tree = ET.parse(path)
        for item in tree.findall('.//class'):
            name = 'backend/' + item.attrib['filename'].replace('\\', '/')
            if '/Migrations/' in name or '/PostgresMigrations/' in name or name.endswith('ModelSnapshot.cs'):
                continue
            if not any('/' + module + '/' in name for module in ['BurgerHouse.Domain', 'BurgerHouse.Application', 'BurgerHouse.Infrastructure', 'BurgerHouse.Api']):
                continue
            target = files.setdefault(name, {})
            for line in item.findall('./lines/line'):
                number, hits = int(line.attrib['number']), int(line.attrib['hits'])
                target[number] = max(target.get(number, 0), hits)
    return files


def summarize(files):
    result = {}
    for path, lines in sorted(files.items()):
        if lines:
            covered = sum(hits > 0 for hits in lines.values())
            result[path] = {'covered': covered, 'total': len(lines), 'lines': round(covered * 100 / len(lines), 2)}
    if not result:
        raise ValueError('No relevant coverage was collected.')
    return result


def check(files, policy):
    for path, minimum in policy.items():
        if path not in files or files[path]['lines'] < minimum:
            raise ValueError(f'Coverage budget failed: {path}, minimum {minimum}%, actual {files.get(path)}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('scope', choices=['web', 'backend'])
    parser.add_argument('directory', nargs='?')
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--output')
    args = parser.parse_args()
    if args.scope == 'web':
        files = {}
        for path, prefix in [('coverage/contracts/lcov.info', ''), ('frontend/coverage/lcov.info', 'frontend/'), ('owner-ui/coverage/lcov.info', 'owner-ui/')]:
            files.update(lcov(ROOT / path, prefix))
    else:
        if not args.directory:
            parser.error('Backend reports directory is required.')
        files = backend(args.directory)
    summary = summarize(files)
    if args.check:
        policy = json.loads((ROOT / 'scripts/quality/coverage-policy.json').read_text(encoding='utf-8'))
        check(summary, policy[args.scope])
    data = json.dumps(summary, indent=2) + '\n'
    if args.output:
        target = pathlib.Path(args.output)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(data, encoding='utf-8')
    print(data)
