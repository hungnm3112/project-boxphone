'use client';

import { useState } from 'react';
import {
  Edit3,
  FolderKanban,
  FolderPlus,
  Lock,
  Smartphone,
  Trash2,
  Unlock,
} from 'lucide-react';
import { ConfirmModal } from '@/components/common/confirm_modal';
import { ListFilterBar } from '@/components/common/list_filter_bar';
import { PaginationBar } from '@/components/common/pagination_bar';
import { use_toast } from '@/components/common/toast_provider';
import { AssignDevicesModal } from '@/components/device_groups/assign_devices_modal';
import { DeviceGroupFormModal } from '@/components/device_groups/device_group_form_modal';
import {
  delete_device_group_action,
  toggle_device_group_status_action,
} from '@/lib/actions/device_groups_actions';
import { cn } from '@/lib/cn';
import { get_group_dot_class } from '@/lib/group_colors';
import type { PaginatedData } from '@/types/api';
import type { DeviceGroupItem, DeviceLookupItem } from '@/types/devices';

export function DeviceGroupsClient({
  paginated_groups,
  device_lookup,
}: {
  paginated_groups: PaginatedData<DeviceGroupItem>;
  device_lookup: DeviceLookupItem[];
}) {
  const { show_success, show_error } = use_toast();

  const [is_form_open, set_is_form_open] = useState(false);
  const [editing_group, set_editing_group] = useState<DeviceGroupItem | null>(
    null,
  );
  const [assigning_group, set_assigning_group] =
    useState<DeviceGroupItem | null>(null);
  const [confirm_target, set_confirm_target] = useState<{
    mode: 'delete' | 'toggle_status';
    group: DeviceGroupItem;
  } | null>(null);
  const [is_processing, set_is_processing] = useState(false);

  const handle_confirm_action = async () => {
    if (!confirm_target || is_processing) return;
    set_is_processing(true);
    try {
      const { mode, group } = confirm_target;
      if (mode === 'delete') {
        const res = await delete_device_group_action(group._id);
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(res.data.message);
      } else {
        const next_status: 0 | 1 = group.status === 1 ? 0 : 1;
        const res = await toggle_device_group_status_action(
          group._id,
          next_status,
        );
        if (!res.success) {
          show_error(res.message);
          return;
        }
        show_success(
          next_status === 1
            ? `Đã mở khóa nhóm '${group.name}'`
            : `Đã khóa mềm nhóm '${group.name}'`,
        );
      }
      set_confirm_target(null);
    } catch {
      show_error('Thao tác thất bại do lỗi kết nối');
    } finally {
      set_is_processing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-6 w-6 shrink-0 text-primary" />
            <h1 className="text-xl font-bold text-white sm:text-2xl">
              Quản lý Nhóm Thiết bị
            </h1>
          </div>
          <p className="mt-1 text-sm text-secondary">
            Phân nhóm logic các máy BoxPhone theo Box vật lý hoặc mục đích vận
            hành để lọc nhanh trên Tường màn hình và chạy kịch bản theo lô.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            set_editing_group(null);
            set_is_form_open(true);
          }}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover"
        >
          <FolderPlus className="h-4 w-4 shrink-0" />
          <span>Tạo nhóm mới</span>
        </button>
      </div>

      <ListFilterBar placeholder="Tìm kiếm theo tên nhóm hoặc mô tả tiếng Việt..." />

      <div className="overflow-hidden rounded-xl border border-surface-border bg-surface-card">
        {paginated_groups.items.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <FolderKanban className="h-10 w-10 shrink-0 text-secondary-muted" />
            <h3 className="mt-3 text-sm font-semibold text-white">
              Chưa có nhóm thiết bị nào
            </h3>
            <p className="mt-1 max-w-md text-xs text-secondary">
              Hãy bấm nút &quot;Tạo nhóm mới&quot; để khởi tạo nhóm máy đầu tiên
              cho dàn BoxPhone của bạn.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-surface-border bg-surface text-xs uppercase text-secondary">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tên nhóm &amp; Nhãn màu</th>
                  <th className="px-4 py-3 font-semibold">Mô tả</th>
                  <th className="px-4 py-3 font-semibold">Số máy</th>
                  <th className="px-4 py-3 font-semibold">Trạng thái</th>
                  <th className="px-4 py-3 font-semibold">Ngày tạo</th>
                  <th className="px-4 py-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {paginated_groups.items.map((grp) => (
                  <tr key={grp._id} className="hover:bg-surface/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 rounded-full',
                            get_group_dot_class(grp.color),
                          )}
                        />
                        <span className="font-semibold text-white">
                          {grp.name}
                        </span>
                      </div>
                    </td>
                    <td className="max-w-xs truncate text-ellipsis px-4 py-3 text-xs text-secondary">
                      {grp.description || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
                        {grp.device_count} máy
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium',
                          grp.status === 1
                            ? 'bg-success-muted text-emerald-300'
                            : 'bg-danger-muted text-red-200',
                        )}
                      >
                        {grp.status === 1 ? 'Hoạt động' : 'Đã khóa'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-secondary">
                      {new Date(grp.createdAt).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={grp.status !== 1}
                          onClick={() => set_assigning_group(grp)}
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-xs font-medium text-indigo-300 hover:border-primary hover:text-white disabled:opacity-40"
                        >
                          <Smartphone className="h-3.5 w-3.5 shrink-0" />
                          <span>Gán máy</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            set_editing_group(grp);
                            set_is_form_open(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-primary hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5 shrink-0" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            set_confirm_target({
                              mode: 'toggle_status',
                              group: grp,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-surface-border bg-surface px-2.5 py-1 text-xs font-medium text-amber-300 hover:border-warning"
                        >
                          {grp.status === 1 ? (
                            <>
                              <Lock className="h-3.5 w-3.5 shrink-0" />
                              <span>Khóa</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5 shrink-0" />
                              <span>Mở</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            set_confirm_target({ mode: 'delete', group: grp })
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-danger-muted px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-danger hover:text-white"
                        >
                          <Trash2 className="h-3.5 w-3.5 shrink-0" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <PaginationBar pagination={paginated_groups.pagination} />

      <DeviceGroupFormModal
        is_open={is_form_open}
        editing_group={editing_group}
        on_close={() => set_is_form_open(false)}
      />

      <AssignDevicesModal
        group={assigning_group}
        all_devices={device_lookup}
        on_close={() => set_assigning_group(null)}
      />

      <ConfirmModal
        is_open={confirm_target !== null}
        title={
          confirm_target?.mode === 'delete'
            ? 'Xóa cứng nhóm thiết bị'
            : confirm_target?.group.status === 1
              ? 'Khóa mềm nhóm thiết bị'
              : 'Mở khóa nhóm thiết bị'
        }
        description={
          confirm_target?.mode === 'delete'
            ? `Bạn sắp xóa nhóm '${confirm_target.group.name}'. Hệ thống sẽ tự động chặn xóa (409) nếu nhóm đang có thiết bị hoặc lịch sử phiên chạy.`
            : `Xác nhận thay đổi trạng thái hoạt động của nhóm '${confirm_target?.group.name ?? ''}'?`
        }
        confirm_label={
          confirm_target?.mode === 'delete' ? 'Xóa nhóm' : 'Xác nhận'
        }
        is_danger={
          confirm_target?.mode === 'delete' ||
          confirm_target?.group.status === 1
        }
        is_loading={is_processing}
        on_confirm={handle_confirm_action}
        on_cancel={() => set_confirm_target(null)}
      />
    </div>
  );
}
