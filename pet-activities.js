(function (root) {
  'use strict';

  const jobs = new WeakMap();
  const requests = new WeakMap();
  const format = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  const fmt = value => Number.isFinite(value) ? format.format(value) : '—';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const catalogName = (entry, id) => entry?.name || `Companion ${id}`;
  const metric = (name, value) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`;
  const header = (name, detail) => `<header class="section-head compact"><div><h2>${name}</h2><p>${detail}</p></div></header>`;

  function load(raw) {
    if (jobs.has(raw)) return jobs.get(raw);
    const job = new Promise((resolve, reject) => {
      const worker = new Worker('pet-activities-worker.js');
      const timeout = setTimeout(() => finish({ error: 'Pet activity data took too long to load.' }), 30000);
      function finish(message) {
        clearTimeout(timeout);
        worker.terminate();
        if (message.error) reject(new Error(message.error));
        else resolve(message.result);
      }
      worker.onmessage = event => finish(event.data);
      worker.onerror = () => finish({ error: 'Could not read pet activities.' });
      try { worker.postMessage(raw); } catch { finish({ error: 'Could not read this save.' }); }
    });
    jobs.set(raw, job);
    job.catch(() => jobs.delete(raw));
    return job;
  }

  function detail(id, title, content) {
    return `<section id="${id}" class="pet-activity-popover" popover="auto" aria-labelledby="${id}-heading"><header><h3 id="${id}-heading">${esc(title)}</h3><button type="button" popovertarget="${id}" popovertargetaction="hide" aria-label="Close details">×</button></header>${content}</section>`;
  }

  function matchCard(match, entries) {
    const id = `pet-match-${match.matchIdx}`;
    const opponent = match.opponentName || 'Opponent';
    const lineup = (label, ids) => `<details><summary>${label} · ${fmt(ids.length)} pets</summary><p>${esc(ids.map(index => catalogName(entries.get(index), index)).join(', ') || '—')}</p></details>`;
    const result = ({ win: 'Win', loss: 'Loss' })[match.result] || 'Result unavailable';
    return `<article><button type="button" class="pet-activity-card" popovertarget="${id}"><small>${esc(match.roundName)}</small><strong>${esc(opponent)}</strong><span>${result}</span></button>
      ${detail(id, opponent, `<p>${esc(match.roundName)} · ${result}</p><dl class="pet-activity-facts">${metric('Saved rounds', fmt(match.battleRounds.length))}${match.isQualifying ? metric('Your lives before the match', fmt(match.playerLives)) : ''}</dl>${lineup('Your lineup', match.playerPets)}${lineup('Opponent lineup', match.opponentPets)}`)}</article>`;
  }

  function tournamentPage(snapshot, entries) {
    return `${header('Grand Tournament', 'Division, match history, and standings from your save.')}
      <dl class="pet-activity-facts">${metric('Saved tournament', fmt(snapshot.day))}${metric('Division', snapshot.division || '—')}${metric('Division rank', fmt(snapshot.rank))}${metric('Entry', snapshot.entered === null ? '—' : snapshot.entered ? 'Registered' : 'Not registered')}</dl>
      <h3>Match history</h3>${snapshot.matches.length ? `<div class="pet-activity-grid">${snapshot.matches.map(match => matchCard(match, entries)).join('')}</div>` : '<p>No matches in this export.</p>'}
      <h3>Saved standings</h3>${snapshot.leaderboard.length ? `<ol class="pet-standings">${snapshot.leaderboard.map(player => `<li><span>${esc(player.name)}</span><strong>${fmt(player.points)} points</strong></li>`).join('')}</ol>` : '<p>No standings in this export.</p>'}`;
  }

  function shopOffers(offers, plus, crystals, entries) {
    if (!offers.length) return '<p>No offers in this export.</p>';
    return `<div class="pet-activity-grid">${offers.map(offer => {
      const pet = entries.get(offer.companionIndex);
      const name = pet?.name || offer.name || catalogName(null, offer.companionIndex);
      const id = `pet-offer-${plus ? 'plus' : 'base'}-${offer.companionIndex}`;
      const stock = plus && !pet?.ownershipKnown ? 'Ownership unavailable' : pet?.upgraded && plus ? 'Already upgraded' : !pet?.owned && plus ? 'Requires the base pet' : crystals === null ? 'Balance unavailable' : crystals >= offer.price ? 'Affordable' : `${fmt(offer.price - crystals)} more crystals`;
      const art = pet ? `<img src="assets/pets-static/${encodeURIComponent(root.PetsPage.spriteCode(pet.code))}.png" width="32" height="32" alt="" data-image-fallback="hide">` : '';
      return `<article><button type="button" class="pet-activity-card" popovertarget="${id}">${art}<strong>${esc(name)}</strong><span>${fmt(offer.price)} crystals</span></button>
        ${detail(id, name, `<dl class="pet-activity-facts">${metric('Saved price', `${fmt(offer.price)} crystals`)}${offer.price !== offer.listPrice ? metric('List price', `${fmt(offer.listPrice)} crystals`) : ''}${metric('Status', stock)}</dl>`)}</article>`;
    }).join('')}</div>`;
  }

  function shopPage(snapshot, entries) {
    return `${header('Pet Mart', 'Saved offers and discounted prices.')}
      <dl class="pet-activity-facts">${metric('Pet Crystals', fmt(snapshot.crystals))}${metric('Shop day', fmt(snapshot.day))}</dl>
      <h3>Pet Mart offers</h3>${shopOffers(snapshot.offers, false, snapshot.crystals, entries)}
      <h3>Pet Mart+ upgrades</h3>${shopOffers(snapshot.plusOffers, true, snapshot.crystals, entries)}`;
  }

  function raidsPage(snapshot, entries) {
    const registration = snapshot.entered === true ? 'Registered' : snapshot.closed === true ? 'Closed' : snapshot.entered === false && snapshot.closed === false ? 'Open' : '—';
    return `${header('Pet Raids', 'Saved registration and rewards by difficulty.')}
      <dl class="pet-activity-facts">${metric('Saved raid day', fmt(snapshot.day))}${metric('Registration in save', registration)}</dl>
      <h3>Raid rewards</h3>${snapshot.rewards.length ? `<div class="pet-activity-grid">${snapshot.rewards.map(entry => `<article class="pet-activity-card"><strong>Difficulty ${entry.difficulty}</strong>${entry.rewards.length ? entry.rewards.map(reward => `<span>${esc(catalogName(entries.get(reward.id), reward.id))} · 1 in ${fmt(reward.denominator)}</span>`).join('') : '<span>Rewards unavailable</span>'}</article>`).join('')}</div>` : '<p>No raid rewards in this export.</p>'}
      <p>Live raid results and difficulty unlocks require a server snapshot.</p>`;
  }

  async function render(host, page, raw, afterRender) {
    const request = {};
    requests.set(host, request);
    const active = () => requests.get(host) === request && host.dataset.page === page;
    const title = { petTournament: 'Grand Tournament', petMart: 'Pet Mart', petRaids: 'Pet Raids' }[page];
    host.innerHTML = `${header(title, 'Saved companion activity.')}<p role="status">Loading saved activity…</p>`;
    afterRender();
    try {
      const snapshot = await load(raw);
      if (!active()) return;
      const ownership = root.PetsPage.model({}, raw);
      const entries = new Map(ownership.all.map(entry => [entry.id, { ...entry, ownershipKnown: ownership.available }]));
      const content = page === 'petTournament' ? tournamentPage(snapshot.tournament, entries) : page === 'petMart' ? shopPage(snapshot.shop, entries) : raidsPage(snapshot.raid, entries);
      host.innerHTML = `<div class="pet-activities">${content}</div>`;
      afterRender();
    } catch (error) {
      if (!active()) return;
      host.innerHTML = `${header(title, 'Saved companion activity.')}<p role="alert">${esc(error.message)}</p><button class="secondary" type="button" data-pet-retry>Retry</button>`;
      afterRender();
      host.querySelector('[data-pet-retry]').onclick = () => render(host, page, raw, afterRender);
    }
  }

  root.PetActivities = { render };
})(window);
