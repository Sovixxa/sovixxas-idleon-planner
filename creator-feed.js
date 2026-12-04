(function (root) {
  'use strict';

  const pageSize = 12;
  const day = 24 * 60 * 60 * 1000;
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
  const videoId = /^[A-Za-z0-9_-]{11}$/;
  const publishedFeed = 'https://raw.githubusercontent.com/Sovixxa/sovixxas-idleon-planner/refs/heads/creator-feed/creator-feed.json';
  let pendingChannels;

  async function fetchChannels(url, options) {
    const response = await fetch(url, { cache: 'no-cache', ...options });
    if (!response.ok) throw new Error('Video feed unavailable');
    const data = await response.json();
    if (!Array.isArray(data?.channels)) throw new Error('Invalid video feed');
    const channels = data.channels.filter(channel => channel && /^UC[A-Za-z0-9_-]{22}$/.test(channel.id)
      && typeof channel.name === 'string' && Array.isArray(channel.videos)).map(channel => ({
      ...channel,
      videos: channel.videos.filter(video => video && videoId.test(video.id) && typeof video.title === 'string'
        && Number.isFinite(Date.parse(video.publishedAt))),
    }));
    if (!channels.length) throw new Error('Invalid video feed');
    return channels;
  }

  async function loadFeed() {
    const { origin, pathname } = root.location;
    if (origin === 'https://sovixxa.github.io' && pathname.startsWith('/sovixxas-idleon-planner/')) {
      try {
        return await fetchChannels(publishedFeed, {
          credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(2500),
        });
      } catch {
        // The snapshot shipped with the planner is still available.
      }
    }
    return fetchChannels('creator-feed.json');
  }

  function loadChannels() {
    if (!pendingChannels) {
      pendingChannels = loadFeed().finally(() => { pendingChannels = undefined; });
    }
    return pendingChannels;
  }

  function latestVideos(channels) {
    const available = channels.flatMap(channel => channel.videos.map(video => ({ video, channel })));
    available.sort((a, b) => Date.parse(b.video.publishedAt) - Date.parse(a.video.publishedAt));
    const seen = new Set();
    return available.filter(({ video }) => {
      if (seen.has(video.id)) return false;
      seen.add(video.id);
      return true;
    });
  }

  function videoCard(video, channel) {
    const link = document.createElement('a');
    link.className = 'creator-feed-card';
    link.href = `https://www.youtube.com/watch?v=${video.id}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';

    const preview = document.createElement('div');
    preview.className = 'creator-feed-preview';
    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.width = 320;
    image.height = 180;
    image.addEventListener('error', () => image.remove());
    image.src = `https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`;
    preview.append(image);

    const caption = document.createElement('div');
    caption.className = 'creator-feed-caption';
    const title = document.createElement('h3');
    title.textContent = video.title;
    const details = document.createElement('p');
    details.className = 'creator-feed-byline';
    const author = document.createElement('span');
    author.textContent = channel.name;
    const separator = document.createElement('span');
    separator.className = 'creator-feed-separator';
    separator.textContent = ' · ';
    const date = document.createElement('time');
    date.dateTime = video.publishedAt;
    date.textContent = dateFormat.format(new Date(video.publishedAt));
    details.append(author, separator, date);
    caption.append(title, details);
    link.append(preview, caption);
    return link;
  }

  function render(host) {
    host.innerHTML = `<section class="creator-feed" aria-labelledby="creatorFeedTitle">
      <div class="section-head compact"><div><p class="eyebrow">Misc</p><h2 id="creatorFeedTitle">Creator Feed</h2><p>Recent YouTube uploads from IdleOn creators.</p></div></div>
      <div class="creator-feed-controls" hidden>
        <label for="creatorFeedChannel">Creator</label>
        <select id="creatorFeedChannel"><option value="">All creators</option></select>
        <a data-channel-link target="_blank" rel="noopener noreferrer" hidden>Open YouTube channel ↗</a>
      </div>
      <p class="creator-feed-status" role="status">Loading videos…</p>
      <p class="creator-feed-stale" hidden></p>
      <div class="creator-feed-grid"></div>
      <button type="button" class="secondary" data-feed-more hidden>Show more videos</button>
      <button type="button" class="secondary" data-feed-retry hidden>Retry</button>
    </section>`;
    const section = host.firstElementChild;
    const controls = section.querySelector('.creator-feed-controls');
    const filter = section.querySelector('select');
    const channelLink = section.querySelector('[data-channel-link]');
    const status = section.querySelector('.creator-feed-status');
    const stale = section.querySelector('.creator-feed-stale');
    const grid = section.querySelector('.creator-feed-grid');
    const more = section.querySelector('[data-feed-more]');
    const retry = section.querySelector('[data-feed-retry]');

    let channels = [];
    let visible = [];
    let shown = 0;

    function showMore() {
      const next = visible.slice(shown, shown + pageSize);
      grid.append(...next.map(({ video, channel }) => videoCard(video, channel)));
      shown += next.length;
      more.hidden = shown >= visible.length;
      status.textContent = visible.length ? `${shown} of ${visible.length} videos · Newest first` : 'No uploads available.';
    }

    function applyFilter() {
      const selected = channels.find(channel => channel.id === filter.value);
      const sources = selected ? [selected] : channels;
      channelLink.hidden = !selected;
      if (selected) channelLink.href = `https://www.youtube.com/channel/${selected.id}`;

      visible = latestVideos(sources);
      const freshnessThreshold = Date.now() - day;
      stale.hidden = sources.every(channel => Date.parse(channel.checkedAt) >= freshnessThreshold);
      stale.textContent = selected ? 'This channel hasn’t refreshed recently.' : 'Some channels haven’t refreshed recently.';
      grid.replaceChildren();
      shown = 0;
      showMore();
    }

    async function load() {
      retry.hidden = true;
      status.textContent = 'Loading videos…';
      try {
        channels = await loadChannels();
        filter.append(...channels.map(channel => new Option(channel.name, channel.id)));
        controls.hidden = channels.length === 0;
        applyFilter();
      } catch {
        status.textContent = 'Couldn’t load the video feed.';
        retry.hidden = false;
      }
    }

    filter.addEventListener('change', applyFilter);
    more.addEventListener('click', () => {
      const firstNew = shown;
      showMore();
      grid.children[firstNew]?.focus();
    });
    retry.addEventListener('click', load);
    load();
  }

  root.CreatorFeed = { render, loadChannels, latestVideos, videoCard };
})(window);
