import { projectsItem, statusesItem, tokensItem } from '@/lib/store';
import { reposOf, syncStatuses, updateBadge } from '@/lib/sync';

const ALARM = 'sync-statuses';

export default defineBackground(() => {
  const sync = (force = false) =>
    syncStatuses({ force }).catch((cause) => console.error('Failed to update statuses', cause));

  browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  // The service worker restarts often. Only create the alarm if it is missing, so its timer is not reset.
  void browser.alarms.get(ALARM).then((alarm) => {
    if (!alarm) return browser.alarms.create(ALARM, { periodInMinutes: 5 });
  });
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void sync();
  });
  browser.runtime.onInstalled.addListener(() => void sync());
  browser.runtime.onStartup.addListener(() => void sync());

  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'sync') return;
    void sync(true).then(() => sendResponse(true));
    return true;
  });

  projectsItem.watch((next, prev) => {
    const keys = (list: typeof next) => [...reposOf(list ?? []).keys()].sort().join();
    if (keys(next) !== keys(prev)) void sync();
  });
  tokensItem.watch(() => void sync(true));
  statusesItem.watch(() => void updateBadge());
  void updateBadge();
});
