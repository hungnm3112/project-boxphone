'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Bookmark, BookmarkCheck, Loader2, Radio } from 'lucide-react';
import { use_toast } from '@/components/common/toast_provider';
import { execute_batch_device_command_action } from '@/lib/actions/streams_actions';

const LS_LAST_LIVE_URL = 'boxphone_last_fb_live_url';
const LS_SAVED_FANPAGE_URL = 'boxphone_saved_fb_fanpage_url';
const DEFAULT_FANPAGE_URL = 'https://www.facebook.com/suachualaptop24h';

export function FocusLiveLauncher({ device_ids }: { device_ids: string[] }) {
  const { show_success, show_error } = use_toast();
  const [live_url, set_live_url] = useState('');
  const [fanpage_url, set_fanpage_url] = useState(DEFAULT_FANPAGE_URL);
  const [busy_mode, set_busy_mode] = useState<'live' | 'page' | null>(null);

  useEffect(() => {
    try {
      const saved_live = window.localStorage.getItem(LS_LAST_LIVE_URL);
      const saved_page = window.localStorage.getItem(LS_SAVED_FANPAGE_URL);
      if (saved_live) set_live_url(saved_live);
      if (saved_page) set_fanpage_url(saved_page);
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  const launch_fb_url = async (target: string, mode: 'live' | 'page') => {
    const clean = target.trim();
    if (!clean || busy_mode || device_ids.length === 0) return;
    set_busy_mode(mode);
    try {
      if (mode === 'live') {
        try { window.localStorage.setItem(LS_LAST_LIVE_URL, clean); } catch { /* ignore */ }
      }
      const res = await execute_batch_device_command_action({
        device_ids,
        command_type: 'open_facebook_url',
        target_url: clean,
      });
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(
        mode === 'live'
          ? `Đã mở thẳng phòng Live trên ${res.data.succeeded}/${res.data.total} máy`
          : `Đã mở thẳng Fanpage trên ${res.data.succeeded}/${res.data.total} máy`,
      );
    } catch {
      show_error('Lỗi kết nối khi mở Link Facebook');
    } finally {
      set_busy_mode(null);
    }
  };

  const handle_submit_live = (evt: FormEvent) => {
    evt.preventDefault();
    void launch_fb_url(live_url, 'live');
  };

  const handle_save_fanpage_bookmark = () => {
    const clean = live_url.trim();
    if (!clean) {
      show_error('Hãy dán link Fanpage vào ô trên trước khi bấm Lưu Page');
      return;
    }
    set_fanpage_url(clean);
    try { window.localStorage.setItem(LS_SAVED_FANPAGE_URL, clean); } catch { /* ignore */ }
    show_success('Đã lưu link Fanpage mặc định 1-Click');
  };

  return (
    <form
      onSubmit={handle_submit_live}
      className="space-y-1.5 border-b border-surface-border bg-rose-950/15 p-2.5"
    >
      <input
        type="text"
        value={live_url}
        onChange={(e) => set_live_url(e.target.value)}
        placeholder="Dán link Live / Fanpage FB..."
        maxLength={1000}
        className="w-full rounded-lg border border-rose-500/35 bg-surface px-2.5 py-1.5 text-xs text-white placeholder-secondary-muted outline-none focus:border-rose-400"
      />
      <button
        type="submit"
        disabled={!live_url.trim() || busy_mode !== null}
        className="flex w-full items-center justify-center gap-1.5 rounded-md bg-rose-600 py-1.5 text-[11px] font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
      >
        {busy_mode === 'live' ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        ) : (
          <Radio className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>Vào thẳng Live ({device_ids.length} máy)</span>
      </button>
      <div className="grid grid-cols-3 gap-1">
        <button
          type="button"
          disabled={busy_mode !== null}
          onClick={() => void launch_fb_url(fanpage_url, 'page')}
          title={`Mở thẳng Fanpage đã lưu: ${fanpage_url}`}
          className="col-span-2 inline-flex items-center justify-center gap-1 rounded-md border border-blue-500/35 bg-blue-500/15 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25 disabled:opacity-50"
        >
          {busy_mode === 'page' ? (
            <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
          ) : (
            <BookmarkCheck className="h-3 w-3 shrink-0 text-blue-300" />
          )}
          <span>Mở Fanpage lưu</span>
        </button>
        <button
          type="button"
          onClick={handle_save_fanpage_bookmark}
          title="Lưu link đang dán ở ô trên làm Fanpage mặc định"
          className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface py-1 text-[11px] text-secondary hover:border-blue-400 hover:text-white"
        >
          <Bookmark className="h-3 w-3 shrink-0" />
          <span>Lưu</span>
        </button>
      </div>
    </form>
  );
}
