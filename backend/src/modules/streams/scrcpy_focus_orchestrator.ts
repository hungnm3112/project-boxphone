import { Model } from 'mongoose';
import { BinaryFrameSender } from '../../types/streams_types';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { ScrcpyFocusSessionManager } from '../adb/scrcpy_focus_session_manager';
import { DeviceDocument } from '../devices/schemas/device_schema';

export async function try_attach_h264_focus_and_slaves(params: {
  client_id: string;
  master_id: string;
  slave_ids: string[];
  target_fps: number;
  target_max_size: number;
  target_bitrate: number;
  force_fresh?: boolean;
  send_frame: BinaryFrameSender;
  device_model: Model<DeviceDocument>;
  blacklist_guard: AdbBlacklistGuard;
  focus_manager: ScrcpyFocusSessionManager;
}): Promise<{
  handled: boolean;
  master_subscribed: boolean;
  skipped_blacklisted: boolean;
}> {
  const master_doc = await params.device_model
    .findOne({ _id: params.master_id, status: 1 })
    .select(
      '_id serial mac_address ip_address adb_port screen_width screen_height',
    )
    .lean();

  if (!master_doc) {
    return {
      handled: true,
      master_subscribed: false,
      skipped_blacklisted: false,
    };
  }
  if (params.blacklist_guard.is_device_blacklisted(master_doc)) {
    return {
      handled: true,
      master_subscribed: false,
      skipped_blacklisted: true,
    };
  }

  const h264_ok = await params.focus_manager.attach_master_viewer({
    client_id: params.client_id,
    device: {
      device_id: String(master_doc._id),
      serial: master_doc.serial,
      mac_address: master_doc.mac_address ?? null,
      ip_address: master_doc.ip_address,
      adb_port: master_doc.adb_port,
      screen_width: master_doc.screen_width,
      screen_height: master_doc.screen_height,
    },
    max_fps: params.target_fps,
    max_size: params.target_max_size,
    bitrate: params.target_bitrate,
    force_fresh: params.force_fresh,
    send_frame: params.send_frame,
  });

  if (params.slave_ids.length > 0) {
    void warm_slave_sessions_bg(
      params.client_id,
      params.slave_ids,
      params.device_model,
      params.focus_manager,
    );
  }

  return {
    handled: h264_ok,
    master_subscribed: h264_ok,
    skipped_blacklisted: false,
  };
}

export async function warm_slave_sessions_bg(
  client_id: string,
  slave_ids: string[],
  device_model: Model<DeviceDocument>,
  focus_manager: ScrcpyFocusSessionManager,
): Promise<void> {
  const slaves = await device_model
    .find({ _id: { $in: slave_ids.slice(0, 45) }, status: 1 })
    .select(
      '_id serial mac_address ip_address adb_port screen_width screen_height connection_status',
    )
    .lean();

  const online_slaves = slaves.filter((s) => s.connection_status !== 'offline');
  const batch_size = 4;
  for (let i = 0; i < online_slaves.length; i += batch_size) {
    const chunk = online_slaves.slice(i, i + batch_size);
    await Promise.all(
      chunk.map((s) =>
        focus_manager.warm_slave_control_session(client_id, {
          device_id: String(s._id),
          serial: s.serial,
          mac_address: s.mac_address ?? null,
          ip_address: s.ip_address,
          adb_port: s.adb_port,
          screen_width: s.screen_width,
          screen_height: s.screen_height,
        }),
      ),
    );
  }
}
