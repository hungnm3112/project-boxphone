'use client';

import { useState, type FormEvent } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowUp, BatteryCharging, CheckSquare, Circle, CornerDownLeft,
  Delete, Facebook, FolderSync, Hash, Loader2, Power, RotateCcw, RotateCw, Send,
  Smartphone, Square, Sun, Volume1, Volume2, X,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { use_toast } from '@/components/common/toast_provider';
import { FocusLiveLauncher } from '@/components/screen_wall/focus_live_launcher';
import { execute_batch_device_command_action } from '@/lib/actions/streams_actions';
import type { DeviceItem } from '@/types/devices';
import type { WsControlInputPayload } from '@/types/streams';

type QuickCmdType = 'mock_battery_full' | 'open_facebook' | 'wake' | 'rotate_portrait' | 'rotate_landscape';

export function FocusActionStrip({
  master_device, candidate_slaves_count, selected_slave_ids,
  on_select_all_slaves, on_select_same_group, on_clear_slaves,
  on_open_edit_device, on_close, on_dispatch_input,
}: {
  master_device: DeviceItem; candidate_slaves_count: number; selected_slave_ids: string[];
  on_select_all_slaves: () => void; on_select_same_group: () => void; on_clear_slaves: () => void;
  on_open_edit_device: () => void; on_close: () => void;
  on_dispatch_input: (payload: WsControlInputPayload) => void;
}) {
  const { show_success, show_error } = use_toast();
  const [unicode_input, set_unicode_input] = useState('');
  const [is_reboot_open, set_is_reboot_open] = useState(false);
  const [is_rebooting, set_is_rebooting] = useState(false);
  const [running_cmd, set_running_cmd] = useState<QuickCmdType | null>(null);

  const total_targets = 1 + selected_slave_ids.length;
  const slot_label = master_device.slot_number !== null ? String(master_device.slot_number).padStart(2, '0') : '—';

  const handle_quick_batch = async (command_type: QuickCmdType, label: string) => {
    if (running_cmd) return;
    set_running_cmd(command_type);
    try {
      const res = await execute_batch_device_command_action({
        device_ids: [master_device._id, ...selected_slave_ids],
        command_type,
      });
      if (!res.success) return show_error(res.message);
      show_success(`Đã ${label} cho ${res.data.succeeded}/${res.data.total} máy`);
    } catch { show_error(`Lỗi kết nối khi ${label}`); } finally { set_running_cmd(null); }
  };

  const send_key = (key_code: number) => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: selected_slave_ids,
      action_type: 'key_event',
      key_code,
    });
  };

  const send_quick_scroll = (direction: 'up' | 'down') => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: selected_slave_ids,
      action_type: 'swipe',
      x_ratio: 0.5,
      y_ratio: direction === 'up' ? 0.78 : 0.25,
      end_x_ratio: 0.5,
      end_y_ratio: direction === 'up' ? 0.24 : 0.78,
      duration_ms: 280,
    });
  };

  const handle_paste_submit = (evt: FormEvent) => {
    evt.preventDefault();
    if (!unicode_input) return;
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: selected_slave_ids,
      action_type: 'paste_text',
      unicode_text: unicode_input,
    });
    show_success(`Đã gửi văn bản tới ${total_targets} máy`);
    set_unicode_input('');
  };

  const handle_confirm_reboot = async () => {
    if (is_rebooting) return;
    set_is_rebooting(true);
    try {
      const res = await execute_batch_device_command_action({
        device_ids: [master_device._id, ...selected_slave_ids],
        command_type: 'reboot',
      });
      if (!res.success) {
        show_error(res.message);
        return;
      }
      show_success(
        `Đã phát lệnh khởi động lại ${res.data.succeeded}/${res.data.total} máy`,
      );
      set_is_reboot_open(false);
    } catch {
      show_error('Lỗi kết nối khi khởi động lại thiết bị');
    } finally {
      set_is_rebooting(false);
    }
  };

  const menu_btn_cls =
    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-200 transition hover:bg-surface hover:text-white';

  return (
    <div className="flex w-full flex-col overflow-hidden rounded-2xl border border-emerald-500/35 bg-surface-card shadow-xl sm:w-[232px]">
      {/* Header màu xanh lục giống thanh công cụ dọc Xiaowei: "18 SM-G950F [X]" */}
      <div className="flex items-center justify-between gap-1.5 border-b border-emerald-500/30 bg-emerald-900/45 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="text-sm font-extrabold text-emerald-400">
            {slot_label}
          </span>
          <span className="truncate text-ellipsis text-xs font-semibold text-emerald-100">
            {master_device.model ?? master_device.name}
          </span>
        </div>
        <button
          type="button"
          onClick={on_close}
          className="inline-flex shrink-0 items-center gap-1 rounded-md bg-slate-900/60 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-danger hover:text-white"
        >
          <X className="h-3.5 w-3.5 shrink-0" />
          <span>Đóng</span>
        </button>
      </div>

      {/* Bộ chọn nhanh máy đồng bộ (hoặc tích nút Sync trực tiếp trên các thẻ bên trái) */}
      <div className="border-b border-surface-border bg-surface/60 p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-secondary">Đồng bộ máy phụ:</span>
          <strong className="text-emerald-400">
            +{selected_slave_ids.length}/{candidate_slaves_count} máy
          </strong>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          <button
            type="button"
            onClick={on_select_all_slaves}
            className="inline-flex grow items-center justify-center gap-1 rounded border border-surface-border bg-surface-card px-1.5 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-400"
          >
            <CheckSquare className="h-3 w-3 shrink-0" />
            <span>Tất cả</span>
          </button>
          {master_device.group_id && (
            <button
              type="button"
              onClick={on_select_same_group}
              className="inline-flex grow items-center justify-center gap-1 rounded border border-surface-border bg-surface-card px-1.5 py-1 text-[11px] font-medium text-indigo-300 hover:border-primary"
            >
              <FolderSync className="h-3 w-3 shrink-0" />
              <span>Nhóm</span>
            </button>
          )}
          <button
            type="button"
            onClick={on_clear_slaves}
            className="inline-flex grow items-center justify-center gap-1 rounded border border-surface-border bg-surface-card px-1.5 py-1 text-[11px] font-medium text-secondary hover:text-white"
          >
            <Square className="h-3 w-3 shrink-0" />
            <span>Bỏ</span>
          </button>
        </div>
      </div>

      {/* Ô nhập nhanh Tiếng Việt Unicode ngay trên cột dọc */}
      <form
        onSubmit={handle_paste_submit}
        className="space-y-1.5 border-b border-surface-border p-2.5"
      >
        <input
          type="text"
          value={unicode_input}
          onChange={(e) => set_unicode_input(e.target.value)}
          placeholder="Nhập chữ tiếng Việt..."
          maxLength={2000}
          className="w-full rounded-lg border border-surface-border bg-surface px-2.5 py-1.5 text-xs text-white placeholder-secondary-muted outline-none focus:border-emerald-400"
        />
        <div className="grid grid-cols-3 gap-1">
          <button type="submit" disabled={unicode_input.length === 0} className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-600 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
            <Send className="h-3 w-3 shrink-0" />
            <span>Gửi</span>
          </button>
          <button type="button" onClick={() => send_key(67)} className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface py-1 text-[11px] text-slate-200 hover:text-white">
            <Delete className="h-3 w-3 shrink-0" />
            <span>Del</span>
          </button>
          <button type="button" onClick={() => send_key(66)} className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface py-1 text-[11px] text-slate-200 hover:text-white">
            <CornerDownLeft className="h-3 w-3 shrink-0" />
            <span>Enter</span>
          </button>
        </div>
      </form>

      {/* Ô vào thẳng Link Live & Bookmark Fanpage 1-Click */}
      <FocusLiveLauncher device_ids={[master_device._id, ...selected_slave_ids]} />

      {/* Danh sách chức năng dọc kiểu Xiaowei */}
      <div className="grow space-y-0.5 p-1.5">
        <button type="button" onClick={on_open_edit_device} className={menu_btn_cls}>
          <Hash className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
          <span>Đổi số hiệu &amp; Tên máy</span>
        </button>
        <button type="button" disabled={running_cmd !== null} onClick={() => handle_quick_batch('wake', 'bật sáng & giữ sáng màn 24/7')} className={menu_btn_cls}>
          {running_cmd === 'wake' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-400" /> : <Sun className="h-3.5 w-3.5 shrink-0 text-emerald-400" />}
          <span>Đánh thức &amp; Giữ sáng 24/7 ({total_targets})</span>
        </button>
        <button type="button" disabled={running_cmd !== null} onClick={() => handle_quick_batch('open_facebook', 'mở Facebook')} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-blue-300 transition hover:bg-surface hover:text-white disabled:opacity-60">
          {running_cmd === 'open_facebook' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-400" /> : <Facebook className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
          <span>Vào Facebook ({total_targets})</span>
        </button>
        <button type="button" disabled={running_cmd !== null} onClick={() => handle_quick_batch('mock_battery_full', 'kích 100% Pin & Đang sạc')} className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-cyan-200 transition hover:bg-surface hover:text-white disabled:opacity-60">
          {running_cmd === 'mock_battery_full' ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-cyan-300" /> : <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
          <span>Kích Pin 100% &amp; Sạc ({total_targets})</span>
        </button>
        <div className="grid grid-cols-2 gap-1 px-1 py-0.5">
          <button type="button" disabled={running_cmd !== null} onClick={() => handle_quick_batch('rotate_portrait', 'xoay dọc màn hình')} className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface py-1.5 text-[11px] font-medium text-slate-200 hover:border-primary hover:text-white disabled:opacity-60">
            <Smartphone className="h-3 w-3 shrink-0 text-sky-400" />
            <span>Xoay dọc</span>
          </button>
          <button type="button" disabled={running_cmd !== null} onClick={() => handle_quick_batch('rotate_landscape', 'xoay ngang màn hình')} className="inline-flex items-center justify-center gap-1 rounded-md border border-surface-border bg-surface py-1.5 text-[11px] font-medium text-slate-200 hover:border-primary hover:text-white disabled:opacity-60">
            <RotateCw className="h-3 w-3 shrink-0 text-sky-400" />
            <span>Xoay ngang</span>
          </button>
        </div>
        <button type="button" onClick={() => send_key(26)} className={menu_btn_cls}>
          <Power className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>Phím nguồn (Tắt/Mở)</span>
        </button>
        <button type="button" onClick={() => send_quick_scroll('up')} className={menu_btn_cls}>
          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span>Vuốt cuộn lên</span>
        </button>
        <button type="button" onClick={() => send_quick_scroll('down')} className={menu_btn_cls}>
          <ArrowDown className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span>Vuốt cuộn xuống</span>
        </button>
        <button type="button" onClick={() => send_key(24)} className={menu_btn_cls}>
          <Volume2 className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          <span>Tăng âm lượng (+)</span>
        </button>
        <button type="button" onClick={() => send_key(25)} className={menu_btn_cls}>
          <Volume1 className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          <span>Giảm âm lượng (-)</span>
        </button>
        <button
          type="button"
          disabled={is_rebooting}
          onClick={() => set_is_reboot_open(true)}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-red-300 transition hover:bg-danger-muted hover:text-white disabled:opacity-60"
        >
          {is_rebooting ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>Khởi động lại ({total_targets})</span>
        </button>
      </div>

      {/* Cụm 3 phím điều hướng dưới đáy menu dọc giống [□  ○  ◁] của Xiaowei */}
      <div className="grid grid-cols-3 border-t border-surface-border bg-surface py-1.5">
        <button type="button" onClick={() => send_key(187)} className="inline-flex items-center justify-center gap-1 py-1 text-[11px] text-slate-300 hover:text-white">
          <Square className="h-3 w-3 shrink-0" />
          <span>App</span>
        </button>
        <button type="button" onClick={() => send_key(3)} className="inline-flex items-center justify-center gap-1 py-1 text-[11px] text-slate-300 hover:text-white">
          <Circle className="h-3 w-3 shrink-0" />
          <span>Home</span>
        </button>
        <button type="button" onClick={() => send_key(4)} className="inline-flex items-center justify-center gap-1 py-1 text-[11px] text-slate-300 hover:text-white">
          <ArrowLeft className="h-3 w-3 shrink-0" />
          <span>Back</span>
        </button>
      </div>

      <ConfirmModal
        is_open={is_reboot_open}
        title="Khởi động lại thiết bị"
        description={`Xác nhận phát lệnh Reboot xuống máy '${master_device.name}' và ${selected_slave_ids.length} máy phụ đang đồng bộ?`}
        confirm_label="Khởi động lại"
        is_danger={true}
        is_loading={is_rebooting}
        on_confirm={handle_confirm_reboot}
        on_cancel={() => set_is_reboot_open(false)}
      />
    </div>
  );
}
