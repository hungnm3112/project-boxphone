export interface GroupColorPreset {
  hex: string;
  label: string;
  dot_class: string;
  ring_class: string;
}

export const GROUP_COLOR_PRESETS: GroupColorPreset[] = [
  { hex: '#10b981', label: 'Xanh ngọc', dot_class: 'bg-emerald-500', ring_class: 'ring-emerald-400' },
  { hex: '#3b82f6', label: 'Xanh dương', dot_class: 'bg-blue-500', ring_class: 'ring-blue-400' },
  { hex: '#6366f1', label: 'Chàm', dot_class: 'bg-indigo-500', ring_class: 'ring-indigo-400' },
  { hex: '#8b5cf6', label: 'Tím', dot_class: 'bg-violet-500', ring_class: 'ring-violet-400' },
  { hex: '#f59e0b', label: 'Cam vàng', dot_class: 'bg-amber-500', ring_class: 'ring-amber-400' },
  { hex: '#ef4444', label: 'Đỏ', dot_class: 'bg-red-500', ring_class: 'ring-red-400' },
  { hex: '#ec4899', label: 'Hồng', dot_class: 'bg-pink-500', ring_class: 'ring-pink-400' },
  { hex: '#06b6d4', label: 'Xanh lam', dot_class: 'bg-cyan-500', ring_class: 'ring-cyan-400' },
];

export function get_group_dot_class(hex?: string | null): string {
  const normalized = hex?.trim().toLowerCase();
  const found = GROUP_COLOR_PRESETS.find((p) => p.hex === normalized);
  return found ? found.dot_class : 'bg-emerald-500';
}
