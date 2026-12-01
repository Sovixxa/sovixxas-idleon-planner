(function (root) {
  'use strict';

  const trackerIcons = {
    shops: 'assets/nav-EventShop.png',
    construction7: 'assets/CogCry0.png',
  };
  const alertLabels = {
    affordableStampLevels: 'Affordable stamp levels',
    atoms: 'Atom-producing samples',
    captains: 'Captains to review',
    cheaperMasterclassUpgrades: 'Cheaper Masterclass upgrades',
    clusterFarming: 'Cluster farming is off',
    collectibleGarbage: 'Garbage ready to collect',
    cookingMastery: 'Mastery progress to review',
    currencyUpgrades: 'Affordable upgrades',
    daily: 'Daily reset available',
    dailyTries: 'Daily attempts available',
    exoticPurchases: 'Exotic Market purchases',
    featherRestart: 'Feather Restart available',
    fisherooReset: 'Fisheroo Reset available',
    garbageUpgrade: 'Garbage upgrade available',
    gildedStamps: 'Gilded Stamps available',
    idleOutposts: 'Idle outposts',
    insightLevel: 'Insight level targets reached',
    items: 'Tracked items in stock',
    jeweledCogs: 'Jewel Cog pulls available',
    lastLooted: 'Loot check due',
    materials: 'Refinery materials running low',
    megaFeatherRestart: 'Mega Feather Restart available',
    overstimLevel: 'Overstim target reached',
    overkillWorkers: 'Workers to review',
    plots: 'Plots to review',
    randomEvents: 'Random event to check',
    rankUp: 'Refinery rank-up available',
    saltDeficit: 'Salt running low',
    shinyThreshold: 'Shiny catch target reached',
    shimmerIsland: 'Shimmer Island to check',
    stampReducer: 'Stamp discount available',
    studyLevelUp: 'Studies ready to level',
  };

  function alertStatus(details) {
    const entries = Object.entries(details ?? {}).filter(([key, value]) => key !== 'stampReducerValue' &&
      root.DashboardModel.meaningful(value));
    for (const [key, value] of entries) {
      let label = alertLabels[key];
      if (key === 'dailyTries' && Number.isFinite(value?.left)) {
        label = `${value.left} attempt${value.left === 1 ? '' : 's'} left`;
      }
      if (key === 'jeweledCogs' && Number.isFinite(value?.available)) {
        label = `${value.available} Jewel Cog pull${value.available === 1 ? '' : 's'} left`;
      }
      if (key === 'gildedStamps' && Number.isFinite(value)) {
        label = `${value} Gilded Stamp${value === 1 ? '' : 's'} available`;
      }
      if (label) return entries.length > 1 ? `${label} · +${entries.length - 1} more` : label;
    }
    return 'Needs attention';
  }

  function trackerIcon(row, page) {
    if (row.key === 'construction' && row.group === 'World 7') return trackerIcons.construction7;
    const nav = page && document.getElementById(`nav${page[0].toUpperCase()}${page.slice(1)}`);
    const fallback = root.DashboardDetails.system(row);
    return trackerIcons[row.key] || nav?.querySelector('.side-icon')?.getAttribute('src') ||
      (fallback !== 'assets/nav-Dailies.png' ? fallback : null);
  }

  function init(host, onAccountTab) {
    const tabs = Array.from(host.querySelectorAll('.home-account-tabs [role="tab"]'));
    const timers = host.querySelector('#homeTimersTab');
    const panels = tabs.map(tab => host.querySelector(`#${tab.getAttribute('aria-controls')}`));
    const filters = host.querySelectorAll('[data-post-filter]');
    const news = host.querySelector('#homePlannerNews');
    const videos = host.querySelector('#homeVideos');
    const posts = host.querySelector('#homeVideoPosts');
    const status = host.querySelector('#homeVideoStatus');
    const retry = host.querySelector('#homeVideoRetry');
    const allVideos = host.querySelector('#homeAllVideos');
    const dailiesGrid = host.querySelector('#homeDailiesGrid');
    const dailiesStatus = host.querySelector('#homeDailiesStatus');
    const dailiesViews = host.querySelector('.home-dailies-views');
    const dailiesRetry = host.querySelector('#homeDailiesRetry');
    let loading = false;
    let videoKey;
    let dailiesSave;
    let dailyView = 'daily';
    let savedRows = [];
    let trackerRows, trackerRequest, trackerError, countdown;

    function selectTab(selected) {
      tabs.forEach((tab, index) => {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        panels[index].hidden = !active;
      });
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => {
        if (tab.getAttribute('aria-selected') === 'true') return;
        selectTab(tab);
        onAccountTab(tab === timers);
      });
      tab.addEventListener('keydown', event => {
        // There are two tabs, so either arrow moves focus to the other tab.
        const targets = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: tabs.length - 1 };
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        const target = tabs[targets[event.key]];
        target.focus();
        target.click();
      });
    });

    filters.forEach(button => button.addEventListener('click', () => {
      filters.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
      news.hidden = button.dataset.postFilter === 'video';
      videos.hidden = button.dataset.postFilter === 'news';
    }));

    host.querySelector('#homeDailiesMore').addEventListener('click', () => {
      timers.click();
      timers.focus();
    });

    function timerStatus(row) {
      if (row.key === 'minibosses' && Array.isArray(row.details)) {
        const ready = row.details.filter(boss => boss.spawns >= 2).length;
        return ready ? `${ready} at 2+ spawns` : 'Waiting for 2 spawns';
      }
      if (row.status === 'ready') return 'Ready at save time';
      if (row.dueAt) return root.Dashboard.duration(row.dueAt - Date.now());
      return row.message;
    }

    function openTrackers() {
      const timersView = dailyView === 'timers';
      const rows = trackerRows.filter(row => row.enabled && row.section === (timersView ? 'timers' : 'account') &&
        (row.status === 'ready' || (timersView && row.status === 'waiting')) &&
        (row.key !== 'minibosses' || row.details?.length));
      if (timersView) rows.sort((a, b) => Number(b.status === 'ready') - Number(a.status === 'ready') ||
        (a.dueAt ?? Infinity) - (b.dueAt ?? Infinity));
      return rows.map(row => {
        const page = row.key === 'library' ? 'library' : row.page === 'home' ? null : row.page;
        return {
          id: row.id,
          group: row.group,
          name: row.key === 'etc' ? 'Account' : row.label,
          page,
          icon: trackerIcon(row, page),
          status: timersView ? timerStatus(row) : alertStatus(row.details),
          ready: row.status === 'ready',
          dueAt: timersView && row.status === 'waiting' ? row.dueAt : null,
        };
      });
    }

    function requestTrackers() {
      if (trackerRequest) return;
      const request = root.Dashboard.loadHomeTrackers(dailiesSave);
      trackerRequest = request;
      request.promise.then(result => {
        if (trackerRequest !== request) return;
        trackerRequest = null;
        trackerRows = result.rows;
        if (dailyView === 'timers' || dailyView === 'alerts') paintDailies();
      }, () => {
        if (trackerRequest !== request) return;
        trackerRequest = null;
        trackerError = true;
        if (dailyView === 'timers' || dailyView === 'alerts') paintDailies();
      });
    }

    function dailyRow(row) {
      const element = document.createElement(row.page ? 'a' : 'div');
      element.className = 'home-daily-tile';
      element.dataset.daily = row.id;
      element.classList.toggle('is-ready', Boolean(row.ready));
      if (row.page) element.href = `#/${row.page}`;
      const art = document.createElement('span');
      art.className = 'home-daily-icon';
      art.setAttribute('aria-hidden', 'true');
      if (row.icon) {
        const icon = document.createElement('img');
        icon.src = row.icon.startsWith('assets/') ? row.icon : `assets/${row.icon}`;
        icon.alt = '';
        icon.width = icon.height = 22;
        art.append(icon);
      }
      const copy = document.createElement('span');
      copy.className = 'home-daily-copy';
      const name = document.createElement('strong');
      name.textContent = row.name;
      const value = document.createElement('small');
      value.textContent = row.shortcut && row.status === 'Save data unavailable' ? 'Plan next reset' : row.status;
      if (row.dueAt) value.dataset.homeDueAt = row.dueAt;
      copy.append(name, value);
      element.append(art, copy);
      return element;
    }

    function alertGroups(rows) {
      const groups = new Map();
      for (const row of rows) {
        if (!groups.has(row.group)) {
          const section = document.createElement('section');
          section.className = 'home-alert-group';
          const heading = document.createElement('h3');
          heading.textContent = row.group === 'General' ? 'Account-wide' : row.group;
          section.append(heading);
          groups.set(row.group, section);
        }
        groups.get(row.group).append(dailyRow(row));
      }
      return [...groups.values()];
    }

    function paintDailies() {
      clearTimeout(countdown);
      dailiesGrid.replaceChildren();
      dailiesGrid.hidden = true;
      dailiesGrid.dataset.view = dailyView;
      dailiesRetry.hidden = true;
      let rows;
      if (dailyView === 'timers' || dailyView === 'alerts') {
        if (trackerError) {
          dailiesStatus.textContent = 'Could not calculate trackers.';
          dailiesRetry.hidden = false;
          return;
        }
        if (!trackerRows) {
          dailiesStatus.textContent = 'Calculating trackers…';
          requestTrackers();
          return;
        }
        rows = openTrackers();
      } else {
        rows = savedRows.filter(row => row.group === dailyView && (row.ready || row.shortcut));
      }
      const isAlerts = dailyView === 'alerts';
      const isTimers = dailyView === 'timers';
      const count = isAlerts || isTimers ? rows.length : rows.filter(row => row.ready).length;
      const label = isAlerts ? 'active alert' : isTimers ? 'active timer' : 'open check';
      dailiesStatus.textContent = count ? `${count} ${label}${count === 1 ? '' : 's'}` : `No ${label}s in this save.`;
      dailiesGrid.replaceChildren(...(isAlerts ? alertGroups(rows) : rows.map(dailyRow)));
      dailiesGrid.hidden = rows.length === 0;

      const deadlines = dailiesGrid.querySelectorAll('[data-home-due-at]');
      function tick() {
        if (!deadlines.length || host.classList.contains('hidden')) return;
        for (const value of deadlines) value.textContent = root.Dashboard.duration(Number(value.dataset.homeDueAt) - Date.now());
        countdown = setTimeout(tick, 1000);
      }
      tick();
    }

    function renderDailies(raw) {
      if (dailiesSave === raw || (raw && !root.DailiesModel)) return;
      dailiesSave = raw;
      trackerRequest?.cancel();
      trackerRows = trackerRequest = trackerError = null;
      clearTimeout(countdown);
      dailiesGrid.replaceChildren();
      dailiesGrid.hidden = true;
      dailiesViews.hidden = true;
      dailiesRetry.hidden = true;
      dailiesStatus.textContent = 'Load a save to see your daily counts.';
      if (!raw) return;
      try {
        savedRows = root.DailiesModel.homeSummary(raw);
      } catch {
        dailiesStatus.textContent = 'Daily counts could not be read from this save.';
        return;
      }
      dailiesViews.hidden = false;
      paintDailies();
    }

    const dailyButtons = dailiesViews.querySelectorAll('[data-dailies-view]');
    dailyButtons.forEach(button => button.addEventListener('click', () => {
      dailyView = button.dataset.dailiesView;
      dailyButtons.forEach(view => view.setAttribute('aria-pressed', String(view === button)));
      paintDailies();
    }));
    dailiesRetry.addEventListener('click', () => {
      trackerError = false;
      paintDailies();
    });

    function videoPost(video, channel) {
      const card = root.CreatorFeed.videoCard(video, channel);
      const byline = card.querySelector('.creator-feed-byline');
      const avatar = document.createElement('span');
      avatar.className = 'home-video-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = channel.name.trim().split(/\s+/, 2).map(word => word[0]).join('').toUpperCase();
      byline.prepend(avatar);
      card.prepend(byline);
      return card;
    }

    async function refresh() {
      if (dailiesSave && !dailiesViews.hidden && dailyView === 'timers') paintDailies();
      if (loading) return;
      loading = true;
      retry.hidden = true;
      status.textContent = posts.childElementCount ? '' : 'Loading videos…';
      try {
        const channels = await root.CreatorFeed.loadChannels();
        const latest = root.CreatorFeed.latestVideos(channels).slice(0, 6);
        const key = JSON.stringify(latest.map(({ video, channel }) => [video, channel.name]));
        if (key !== videoKey) {
          posts.replaceChildren(...latest.map(({ video, channel }) => videoPost(video, channel)));
          videoKey = key;
        }
        allVideos.hidden = latest.length === 0;
        status.textContent = latest.length ? '' : 'No creator videos available.';
      } catch {
        status.textContent = posts.childElementCount ? 'Couldn’t refresh creator videos.' : 'Couldn’t load creator videos.';
        retry.hidden = false;
      } finally {
        loading = false;
      }
    }

    retry.addEventListener('click', refresh);
    return { refresh, renderDailies, showAccountTab: showTimers => selectTab(showTimers ? timers : tabs[0]) };
  }

  root.HomeBulletin = { init };
})(window);
