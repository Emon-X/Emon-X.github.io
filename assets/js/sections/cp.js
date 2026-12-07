/**
 * sections/cp.js — competitive programming summary metrics, platform cards,
 * regional contest achievements, and active online judges.
 */
import { el, hasValue, safeUrl, externalProps } from '../utils.js';
import { icon } from '../icons.js';

export function renderCP(container, { cp }) {
  if (!cp) return false;

  const metrics = [];
  if (hasValue(cp.summary?.problemsSolved)) {
    metrics.push({ value: cp.summary.problemsSolved, label: 'Problems Solved' });
  }
  if (hasValue(cp.summary?.contests)) {
    metrics.push({ value: cp.summary.contests, label: 'Contests Participated' });
  }

  const platforms = (cp.platforms || []).filter((p) => hasValue(p.name));
  const achievements = (cp.achievements || []).filter((a) => hasValue(a.title));
  const judges = (cp.judges || []).filter(hasValue);

  if (!metrics.length && !platforms.length && !achievements.length) return false;

  const introNode = hasValue(cp.intro) ? el('p', { class: 'cp-intro', text: cp.intro }) : null;

  const metricsNode = metrics.length
    ? el(
        'div',
        { class: 'cp-metrics' },
        metrics.map((m) =>
          el('div', { class: 'card metric-card' }, [
            el('span', { class: 'metric-card__value', text: String(m.value) }),
            el('span', { class: 'metric-card__label', text: m.label }),
          ]),
        ),
      )
    : null;

  const platformsNode = platforms.length
    ? el(
        'div',
        {},
        [
          el('h3', { class: 'cp-subhead', text: 'Online Judge Profiles' }),
          el(
            'div',
            { class: 'cp-platforms' },
            platforms.map((platform) => buildPlatformCard(platform)),
          ),
        ],
      )
    : null;

  const achievementsNode = achievements.length
    ? el(
        'div',
        {},
        [
          el('h3', { class: 'cp-subhead', text: 'Contest Highlights' }),
          el(
            'ul',
            { class: 'achievement-list', role: 'list' },
            achievements.map((item) =>
              el('li', { class: 'card achievement-card' }, [
                el('span', { class: 'achievement-card__icon', 'aria-hidden': 'true' }, icon('award')),
                el('div', { class: 'achievement-card__body' }, [
                  el('div', { class: 'achievement-card__header' }, [
                    el('h4', { class: 'achievement-card__title', text: item.title }),
                    hasValue(item.year)
                      ? el('span', { class: 'achievement-card__year', text: String(item.year) })
                      : null,
                  ]),
                  hasValue(item.detail)
                    ? el('p', { class: 'achievement-card__detail', text: item.detail })
                    : null,
                ]),
              ]),
            ),
          ),
        ],
      )
    : null;

  const judgesNode = judges.length
    ? el('div', { class: 'cp-judges' }, [
        el('span', { class: 'cp-judges__label', text: 'Active across judges:' }),
        el(
          'ul',
          { class: 'tag-list', role: 'list' },
          judges.map((j) => el('li', { class: 'tag', text: j })),
        ),
      ])
    : null;

  container.replaceChildren(
    el('div', { class: 'cp-stack' }, [introNode, metricsNode, platformsNode, achievementsNode, judgesNode]),
  );

  return true;
}

function buildPlatformCard(platform) {
  const href = safeUrl(platform.url);
  const statNodes = [];

  if (hasValue(platform.title)) {
    statNodes.push(el('span', { class: 'platform-card__badge', text: platform.title }));
  }
  if (hasValue(platform.maxRating)) {
    statNodes.push(el('span', { class: 'platform-card__rating', text: `Max Rating: ${platform.maxRating}` }));
  }
  if (hasValue(platform.currentRating)) {
    statNodes.push(el('span', { class: 'platform-card__rating', text: `Current: ${platform.currentRating}` }));
  }
  if (!statNodes.length) {
    statNodes.push(el('span', { class: 'platform-card__rating', text: 'View profile' }));
  }

  const children = [
    el('div', { class: 'platform-card__top' }, [
      el('div', {}, [
        el('h4', { class: 'platform-card__name', text: platform.name }),
        hasValue(platform.handle)
          ? el('p', { class: 'platform-card__handle', text: `@${platform.handle}` })
          : null,
      ]),
      href ? el('span', { class: 'platform-card__ext', 'aria-hidden': 'true' }, icon('external')) : null,
    ]),
    el('div', { class: 'platform-card__stats' }, statNodes),
  ];

  if (href) {
    return el(
      'a',
      {
        class: 'card card--lift platform-card',
        href,
        'aria-label': `${platform.name} profile${hasValue(platform.handle) ? ` (${platform.handle})` : ''}`,
        ...externalProps(href),
      },
      children,
    );
  }

  return el('article', { class: 'card platform-card' }, children);
}
