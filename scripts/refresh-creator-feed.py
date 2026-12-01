import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from http.client import HTTPException
import json
from pathlib import Path
import re
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen
from xml.etree import ElementTree


ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / 'creator-feed.json'
NAMESPACES = {
    'atom': 'http://www.w3.org/2005/Atom',
    'media': 'http://search.yahoo.com/mrss/',
    'yt': 'http://www.youtube.com/xml/schemas/2015',
}
VIDEO_ID = re.compile(r'[A-Za-z0-9_-]{11}')
IDLEON_TITLE = re.compile(r'\b(?:idleon|legendsofidleon)\b', re.IGNORECASE)
IDLEON_TAGS = {'#idleon', '#legendsofidleon'}
VIDEOS_PER_CHANNEL = 8
FILTER_VERSION = 1


def fetch(url):
    request = Request(url, headers={'User-Agent': 'IdleOnPlanner-CreatorFeed/1.0'})
    with urlopen(request, timeout=15) as response:
        return response.read(2_000_000)


def is_idleon_upload(entry, channel, title, curated):
    if not title.casefold().endswith(channel.get('titleSuffix', '').casefold()):
        return False
    if curated or IDLEON_TITLE.search(title):
        return True
    if not channel.get('useDescriptionTags'):
        return False
    description = entry.findtext('media:group/media:description', '', NAMESPACES)
    for line in description.casefold().splitlines():
        tags = line.split()
        if IDLEON_TAGS.issubset(tags) and all(tag.startswith('#') for tag in tags):
            return True
    return False


def read_videos(xml, channel, curated):
    feed = ElementTree.fromstring(xml)
    if feed.tag != f'{{{NAMESPACES["atom"]}}}feed':
        raise ValueError('Expected a YouTube Atom feed')

    entries = feed.findall('atom:entry', NAMESPACES)
    videos = {}
    has_usable_entry = False
    for entry in entries:
        video_id = entry.findtext('yt:videoId', '', NAMESPACES)
        owner = entry.findtext('yt:channelId', '', NAMESPACES)
        title = entry.findtext('atom:title', '', NAMESPACES).strip()
        if owner != channel['id'] or not VIDEO_ID.fullmatch(video_id) or not title:
            continue
        try:
            published_at = datetime.fromisoformat(entry.findtext('atom:published', '', NAMESPACES))
        except ValueError:
            continue
        if published_at.tzinfo is None:
            continue
        has_usable_entry = True
        if not is_idleon_upload(entry, channel, title, curated):
            continue
        videos[video_id] = {
            'id': video_id,
            'title': title,
            'publishedAt': published_at.astimezone(timezone.utc).isoformat(timespec='seconds'),
        }

    if entries and not has_usable_entry:
        raise ValueError('The feed contained no usable videos')

    return list(videos.values())


def channel_sources(channel):
    if playlist_id := channel.get('playlistId'):
        return [(f'playlist_id={playlist_id}', True)]
    sources = [(f'channel_id={channel["id"]}', False)]
    sources.extend((f'playlist_id={playlist_id}', True) for playlist_id in channel.get('playlistIds', []))
    return sources


def refresh_source(channel, source, curated):
    try:
        xml = fetch(f'https://www.youtube.com/feeds/videos.xml?{source}')
        return read_videos(xml, channel, curated)
    except (OSError, HTTPException, ValueError, ElementTree.ParseError) as error:
        print(f'Could not refresh {channel["name"]} ({source}): {error}. Keeping the last available uploads.')
        return None


def refresh_channel(channel, results, previous, checked_at):
    complete = all(result is not None for result in results)
    videos = {}
    if not complete and previous:
        videos.update((video['id'], video) for video in previous['videos'])
    for result in results:
        if result is not None:
            videos.update((video['id'], video) for video in result)
    newest = sorted(videos.values(), key=lambda video: video['publishedAt'], reverse=True)[:VIDEOS_PER_CHANNEL]
    print(f'{channel["name"]}: {len(newest)} IdleOn uploads')
    return {
        **channel,
        'checkedAt': checked_at if complete else (previous or {}).get('checkedAt'),
        'videos': newest,
    }


def snapshot_channels(snapshot):
    if snapshot.get('filterVersion') != FILTER_VERSION:
        return {}
    return {
        channel['id']: channel for channel in snapshot['channels']
        if isinstance(channel.get('checkedAt'), (str, type(None))) and isinstance(channel.get('videos'), list)
        and all(isinstance(video.get('id'), str) and isinstance(video.get('publishedAt'), str)
                for video in channel['videos'])
    }


def write_snapshot(path, channels):
    temporary = NamedTemporaryFile(
        mode='w', encoding='utf-8', newline='\n', dir=path.parent,
        prefix=f'{path.name}.', suffix='.tmp', delete=False,
    )
    temporary_path = Path(temporary.name)
    try:
        with temporary:
            json.dump({'filterVersion': FILTER_VERSION, 'channels': channels}, temporary, ensure_ascii=False, indent=2)
            temporary.write('\n')
        temporary_path.replace(path)
    finally:
        temporary_path.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description='Fetch recent public YouTube uploads.')
    parser.add_argument('--output', type=Path, default=SNAPSHOT)
    parser.add_argument('--previous', type=Path, help='Local snapshot for the last successful uploads')
    parser.add_argument('--site-url', help='Published Pages URL for the last successful uploads')
    args = parser.parse_args()

    seed = json.loads(SNAPSHOT.read_text(encoding='utf-8'))
    bundled = snapshot_channels(seed)
    local = {}
    if args.previous:
        try:
            local = snapshot_channels(json.loads(args.previous.read_text(encoding='utf-8')))
        except FileNotFoundError:
            pass
        except (OSError, ValueError, AttributeError, KeyError, TypeError) as error:
            print(f'Could not read the local snapshot: {error}. Using the bundled snapshot as fallback.')

    published = {}
    if args.site_url:
        try:
            snapshot = json.loads(fetch(f'{args.site_url.rstrip("/")}/creator-feed.json'))
            published = snapshot_channels(snapshot)
        except (OSError, HTTPException, ValueError, AttributeError, KeyError, TypeError) as error:
            print(f'Could not read the published snapshot: {error}. Using the bundled snapshot as fallback.')

    checked_at = datetime.now(timezone.utc).isoformat(timespec='seconds')
    with ThreadPoolExecutor(max_workers=8) as pool:
        jobs = [
            (channel, [pool.submit(refresh_source, channel, source, curated)
                       for source, curated in channel_sources(channel)])
            for channel in seed['channels']
        ]
        channels = []
        for channel, sources in jobs:
            channel_id = channel['id']
            candidates = [local.get(channel_id), published.get(channel_id), bundled.get(channel_id)]
            previous = max(
                (candidate for candidate in candidates if candidate),
                key=lambda candidate: candidate.get('checkedAt') or '',
                default=None,
            )
            channels.append(refresh_channel(channel, [job.result() for job in sources], previous, checked_at))

    write_snapshot(args.output, channels)


if __name__ == '__main__':
    main()
