"""Mirror public asset pointers into a web-root without copying private Cloud files."""
import argparse,json,pathlib,subprocess
p=argparse.ArgumentParser();p.add_argument('--origin',required=True);p.add_argument('--destination',required=True);args=p.parse_args()
root=pathlib.Path(__file__).resolve().parents[2];destination=pathlib.Path(args.destination)
for pointer in (root/'src/assets').rglob('*.asset.json'):
    asset=json.loads(pointer.read_text());url=asset['url']
    if not url.startswith('/__l5e/assets-v1/') or '..' in pathlib.PurePosixPath(url).parts:
        raise ValueError('Unsupported public asset path')
    target=destination/url.lstrip('/');target.parent.mkdir(parents=True,exist_ok=True)
    data=subprocess.check_output(['curl','--fail','--silent','--show-error',args.origin.rstrip('/')+url])
    if len(data)!=asset['size']:raise ValueError('Asset size does not match pointer')
    target.write_bytes(data);target.chmod(0o644)
    print('Copied:',asset['original_filename'])
