'use client';

import { useState, type FormEvent } from 'react';
import {
  CornerDownLeft,
  Delete,
  Loader2,
  Power,
  RotateCcw,
  Send,
  Sun,
  Volume1,
  Volume2,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { use_toast } from '@/components/common/toast_provider';
import { FocusSlavePicker } from '@/components/screen_wall/focus_slave_picker';
import { execute_batch_device_command_action } from '@/lib/actions/streams_actions';
import type { DeviceItem } from '@/types/devices';
import type { WsControlInputPayload } from '@/types/streams';

export function FocusSyncSidebar({
  master_device,
  candidate_slaves,
  selected_slave_ids,
  on_toggle_slave,
  on_select_all_slaves,
  on_select_same_group,
  on_clear_slaves,
  on_dispatch_input,
}: {
  master_device: DeviceItem;
  candidate_slaves: DeviceItem[];
  selected_slave_ids: string[];
  on_toggle_slave: (id: string) => void;
  on_select_all_slaves: () => void;
  on_select_same_group: () => void;
  on_clear_slaves: () => void;
  on_dispatch_input: (payload: WsControlInputPayload) => void;
}) {
  const { show_success, show_error } = use_toast();
  const [unicode_input, set_unicode_input] = useState('');
  const [is_reboot_open, set_is_reboot_open] = useState(false);
  const [is_rebooting, set_is_rebooting] = useState(false);

  const total_targets = 1 + selected_slave_ids.length;

  const handle_paste_submit = (evt: FormEvent) => {
    evt.preventDefault();
    if (!unicode_input) return;
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: selected_slave_ids,
      action_type: 'paste_text',
      unicode_text: unicode_input,
    });
    show_success(
      `Đã gửi chuỗi tiếng Việt tới ${total_targets} máy (Master + ${selected_slave_ids.length} Slave)`,
    );
    set_unicode_input('');
  };

  const send_key = (key_code: number) => {
    on_dispatch_input({
      master_device_id: master_device._id,
      slave_device_ids: selected_slave_ids,
      action_type: 'key_event',
      key_code,
    });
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
        `Đã phát lệnh khởi động lại thành công ${res.data.succeeded}/${res.data.total} máy`,
      );
      set_is_reboot_open(false);
    } catch {
      show_error('Lỗi kết nối khi gửi lệnh khởi động lại thiết bị');
    } finally {
      set_is_rebooting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Thanh nhập nhanh văn bản tiếng Việt Unicode có dấu */}
      <div className="rounded-xl border border-surface-border bg-surface p-3.5">
        <label className="block text-xs font-semibold text-white">
          Nhập nhanh Tiếng Việt Unicode (Gửi đồng loạt {total_targets} máy)
        </label>
        <p className="mt-0.5 text-[11px] text-secondary">
          Chạm vào ô nhập liệu trên màn hình Master bên trái trước, sau đó gõ
          tiếng Việt có dấu và bấm Gửi chữ.
        </p>

        <form onSubmit={handle_paste_submit} className="mt-2.5 flex gap-2">
          <input
            type="text"
            value={unicode_input}
            onChange={(e) => set_unicode_input(e.target.value)}
            placeholder="VD: Xin chào BoxPhone Việt Nam..."
            maxLength={2000}
            className="min-w-0 grow rounded-lg border border-surface-border bg-surface-card px-3 py-2 text-xs text-white placeholder-secondary-muted outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={unicode_input.length === 0}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
            <span>Gửi chữ</span>
          </button>
        </form>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => send_key(67)}
            className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card px-2.5 py-1 text-xs text-slate-200 hover:border-primary hover:text-white"
          >
            <Delete className="h-3.5 w-3.5 shrink-0" />
            <span>Xóa lùi (Del)</span>
          </button>
          <button
            type="button"
            onClick={() => send_key(66)}
            className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface-card px-2.5 py-1 text-xs text-slate-200 hover:border-primary hover:text-white"
          >
            <CornerDownLeft className="h-3.5 w-3.5 shrink-0" />
            <span>Phím Enter</span>
          </button>
        </div>
      </div>

      {/* 2. Cụm lệnh hệ thống & nguồn nhanh */}
      <div className="rounded-xl border border-surface-border bg-surface p-3.5">
        <span className="block text-xs font-semibold text-white">
          Phím cứng &amp; Lệnh hệ thống đồng loạt
        </span>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => send_key(224)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs text-emerald-300 hover:border-success"
          >
            <Sun className="h-3.5 w-3.5 shrink-0" />
            <span>Sáng màn</span>
          </button>
          <button
            type="button"
            onClick={() => send_key(26)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs text-slate-200 hover:border-primary"
          >
            <Power className="h-3.5 w-3.5 shrink-0" />
            <span>Nút nguồn</span>
          </button>
          <button
            type="button"
            onClick={() => send_key(24)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs text-slate-200 hover:border-primary"
          >
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            <span>Âm +</span>
          </button>
          <button
            type="button"
            onClick={() => send_key(25)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-surface-border bg-surface-card px-2.5 py-1.5 text-xs text-slate-200 hover:border-primary"
          >
            <Volume1 className="h-3.5 w-3.5 shrink-0" />
            <span>Âm -</span>
          </button>
          <button
            type="button"
            disabled={is_rebooting}
            onClick={() => set_is_reboot_open(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-danger-muted px-2.5 py-1.5 text-xs font-medium text-red-200 hover:bg-danger hover:text-white disabled:opacity-60"
          >
            {is_rebooting ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>Reboot ({total_targets})</span>
          </button>
        </div>
      </div>

      <FocusSlavePicker
        has_master_group={Boolean(master_device.group_id)}
        candidate_slaves={candidate_slaves}
        selected_slave_ids={selected_slave_ids}
        on_toggle_slave={on_toggle_slave}
        on_select_all_slaves={on_select_all_slaves}
        on_select_same_group={on_select_same_group}
        on_clear_slaves={on_clear_slaves}
      />

      <ConfirmModal
        is_open={is_reboot_open}
        title="Khởi động lại thiết bị"
        description={`Phát lệnh Reboot đồng loạt xuống máy Master '${master_device.name}' và ${selected_slave_ids.length} máy phụ đang chọn (tổng ${total_targets} máy)?`}
        confirm_label="Khởi động lại"
        is_danger={true}
        is_loading={is_rebooting}
        on_confirm={handle_confirm_reboot}
        on_cancel={() => set_is_reboot_open(false)}
      />
    </div>
  );
}
