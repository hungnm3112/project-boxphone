import 'reflect-metadata';
import { ConflictException } from '@nestjs/common';
import { Model, Types } from 'mongoose';
import { ERROR_CODES } from '../../common/constants/error_codes';
import { PERMISSIONS } from '../../common/constants/permissions';
import { RealtimeEventsBus } from '../../common/events/realtime_events_bus';
import { AdbBlacklistGuard } from '../adb/adb_blacklist_guard';
import { AdbInputExecutor } from '../adb/adb_input_executor';
import { ApkPackageDocument } from '../apk_packages/schemas/apk_package_schema';
import { DeviceGroupDocument } from '../device_groups/schemas/device_group_schema';
import { DeviceDocument } from '../devices/schemas/device_schema';
import { ExecutionLogsController } from '../execution_logs/execution_logs_controller';
import { ExecutionLogDocument } from '../execution_logs/schemas/execution_log_schema';
import { FilesService } from '../files/files_service';
import { ScriptDocument } from '../scripts/schemas/script_schema';
import { run_isolated_device_job_flow } from './device_job_flow_runner';
import { ExecutionJobsController } from './execution_jobs_controller';
import { ExecutionJobsService } from './execution_jobs_service';
import { ExecutionWorkerService } from './execution_worker_service';
import { ExecutionJobDocument } from './schemas/execution_job_schema';
import {
  find_uiautomator_node_center,
  parse_uiautomator_bounds,
} from './uiautomator_xml_parser';

describe('Phase 6A — ExecutionWorkerService (JOB-02), UIAutomator XML & Immutable ExecutionLog', () => {
  describe('UIAutomator XML bounds parser & Vietnamese node finder', () => {
    it('computes exact tap center (cx, cy) from bounds="[120,800][960,940]"', () => {
      const res = parse_uiautomator_bounds('[120,800][960,940]');
      expect(res).toEqual({
        cx: 540,
        cy: 870,
        x1: 120,
        y1: 800,
        x2: 960,
        y2: 940,
        bounds_raw: '[120,800][960,940]',
      });
      expect(parse_uiautomator_bounds('[0,0][0,0]')).toBeNull();
    });

    it('locates nodes by Vietnamese text, resource_id, and content_desc with XML entity decoding', () => {
      const sample_xml = `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
        <hierarchy rotation="0">
          <node index="0" text="Bỏ qua &amp; Tiếp tục" resource-id="com.app:id/btn_skip" content-desc="" bounds="[40,100][340,180]" />
          <node index="1" text="Đăng nhập" resource-id="com.app:id/btn_login" content-desc="Nút đăng nhập chính" bounds="[120,1710][960,1850]" />
        </hierarchy>`;

      const by_text = find_uiautomator_node_center(sample_xml, 'text', 'Đăng nhập');
      expect(by_text?.cx).toBe(540);
      expect(by_text?.cy).toBe(1780);

      const by_entity = find_uiautomator_node_center(sample_xml, 'text', 'Bỏ qua & Tiếp tục');
      expect(by_entity?.cx).toBe(190);
      expect(by_entity?.cy).toBe(140);

      const by_short_id = find_uiautomator_node_center(sample_xml, 'resource_id', 'btn_login');
      expect(by_short_id?.cx).toBe(540);
    });
  });

  describe('Separation of Duties (SoD) & Audit Log Immutability', () => {
    it('exposes strictly read-only GET on ExecutionLogsController and no DELETE on ExecutionJobsController', () => {
      const log_methods = Object.getOwnPropertyNames(
        ExecutionLogsController.prototype,
      ).filter((m) => m !== 'constructor');
      expect(log_methods).toEqual(['find_all']);

      const perm_values = Object.values(PERMISSIONS);
      expect(perm_values).toContain('execution_logs.read');
      expect(perm_values).not.toContain('execution_logs.write');
      expect(perm_values).not.toContain('execution_logs.delete');

      const job_methods = Object.getOwnPropertyNames(
        ExecutionJobsController.prototype,
      );
      expect(job_methods).not.toContain('remove');
      expect(job_methods).not.toContain('delete');
    });
  });

  describe('ExecutionJobsService (409 DEVICE_ALREADY_BUSY & Emergency Stop 409 JOB_ALREADY_FINISHED)', () => {
    it('blocks job creation with 409 DEVICE_ALREADY_BUSY when any target phone is busy', async () => {
      const script_id = new Types.ObjectId();
      const dev_id = new Types.ObjectId();

      const mock_script_model = {
        findOne: jest.fn(() => ({
          select: () => ({ lean: async () => ({ _id: script_id, name: 'Test Script' }) }),
        })),
      } as unknown as Model<ScriptDocument>;

      const mock_device_model = {
        find: jest.fn(() => ({
          select: () => ({
            lean: async () => [
              {
                _id: dev_id,
                serial: 'SAFE_SERIAL_01',
                mac_address: '00:E0:9A:00:00:01',
                ip_address: '192.168.1.26',
                adb_port: 5555,
                name: 'Máy 26',
                connection_status: 'busy',
                battery_level: 100,
              },
            ],
          }),
        })),
      } as unknown as Model<DeviceDocument>;

      const svc = new ExecutionJobsService(
        {} as unknown as Model<ExecutionJobDocument>,
        mock_device_model,
        {} as unknown as Model<DeviceGroupDocument>,
        mock_script_model,
        {} as unknown as Model<ApkPackageDocument>,
        { is_device_blacklisted: () => false } as unknown as AdbBlacklistGuard,
        { enqueue_job: jest.fn() } as unknown as ExecutionWorkerService,
        new RealtimeEventsBus(),
      );

      await expect(
        svc.create_and_enqueue(
          {
            job_type: 'run_script',
            script_id: String(script_id),
            target_device_ids: [String(dev_id)],
          },
          String(new Types.ObjectId()),
        ),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: ERROR_CODES.DEVICE_ALREADY_BUSY }),
      });
    });

    it('rejects stopping an already completed job with 409 JOB_ALREADY_FINISHED', async () => {
      const job_id = new Types.ObjectId();
      const mock_job_model = {
        findById: jest.fn(() => ({
          select: () => ({
            lean: async () => ({
              _id: job_id,
              ID: 'JOB0001',
              job_type: 'run_script',
              job_status: 'completed',
              total_devices: 2,
              success_count: 2,
              failed_count: 0,
            }),
          }),
        })),
      } as unknown as Model<ExecutionJobDocument>;

      const svc = new ExecutionJobsService(
        mock_job_model,
        {} as unknown as Model<DeviceDocument>,
        {} as unknown as Model<DeviceGroupDocument>,
        {} as unknown as Model<ScriptDocument>,
        {} as unknown as Model<ApkPackageDocument>,
        { is_device_blacklisted: () => false } as unknown as AdbBlacklistGuard,
        { request_stop_job: jest.fn() } as unknown as ExecutionWorkerService,
        new RealtimeEventsBus(),
      );

      await expect(
        svc.stop_job(String(job_id), { job_status: 'stopped' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Per-Device Fault Isolation in Worker Pipeline', () => {
    it('isolates a failing phone while allowing healthy sibling phones to complete normally', async () => {
      const job_id = new Types.ObjectId();
      const bad_dev_id = new Types.ObjectId();
      const good_dev_id = new Types.ObjectId();
      const created_logs: Array<Record<string, unknown>> = [];

      const mock_job_model = {
        updateOne: jest.fn(async () => ({ acknowledged: true })),
      } as unknown as Model<ExecutionJobDocument>;
      const mock_log_model = {
        create: jest.fn(async (doc: Record<string, unknown>) => {
          created_logs.push(doc);
          return doc;
        }),
      } as unknown as Model<ExecutionLogDocument>;
      const mock_device_model = {
        updateOne: jest.fn(async () => ({ acknowledged: true })),
      } as unknown as Model<DeviceDocument>;

      const mock_adb = {
        execute_device_shell_command: jest.fn(
          async (dev: { ip_address: string }) => dev.ip_address !== '192.168.1.99',
        ),
      } as unknown as AdbInputExecutor;

      const counters = { success: 0, failed: 0 };
      const fake_job = {
        _id: job_id,
        ID: 'JOB0005',
        job_type: 'run_script' as const,
        script_id: new Types.ObjectId(),
        apk_id: null,
        group_id: null,
        triggered_by: new Types.ObjectId(),
        target_device_ids: [bad_dev_id, good_dev_id],
        device_results: [],
        total_devices: 2,
        success_count: 0,
        failed_count: 0,
        job_status: 'running' as const,
        started_at: new Date(),
        finished_at: null,
        unsign_search: 'job0005',
        status: 1,
      };

      const steps = [
        {
          step_order: 1,
          name: 'Bấm Home',
          action_type: 'key_event' as const,
          x_ratio: null,
          y_ratio: null,
          end_x_ratio: null,
          end_y_ratio: null,
          duration_ms: 100,
          selector_type: null,
          selector_value: null,
          input_text: null,
          key_code: 3,
          package_name: null,
          apk_id: null,
          delay_ms: 0,
          timeout_ms: 1000,
          on_error: 'stop_device' as const,
        },
      ];

      await Promise.all([
        run_isolated_device_job_flow({
          job: fake_job,
          device: {
            _id: String(bad_dev_id),
            serial: 'BAD_01',
            mac_address: null,
            ip_address: '192.168.1.99',
            adb_port: 5555,
            name: 'Máy Lỗi',
            slot_number: 13,
            screen_width: 1080,
            screen_height: 2220,
            battery_level: 100,
          },
          loop_count: 1,
          steps,
          apk_file_map: new Map(),
          counters,
          job_model: mock_job_model,
          log_model: mock_log_model,
          device_model: mock_device_model,
          adb_executor: mock_adb,
          files_service: new FilesService(),
          realtime_bus: new RealtimeEventsBus(),
          with_apk_install_slot: (fn) => fn(),
          is_stopped: () => false,
        }),
        run_isolated_device_job_flow({
          job: fake_job,
          device: {
            _id: String(good_dev_id),
            serial: 'GOOD_02',
            mac_address: null,
            ip_address: '192.168.1.26',
            adb_port: 5555,
            name: 'Máy Tốt',
            slot_number: 26,
            screen_width: 1080,
            screen_height: 2400,
            battery_level: 100,
          },
          loop_count: 1,
          steps,
          apk_file_map: new Map(),
          counters,
          job_model: mock_job_model,
          log_model: mock_log_model,
          device_model: mock_device_model,
          adb_executor: mock_adb,
          files_service: new FilesService(),
          realtime_bus: new RealtimeEventsBus(),
          with_apk_install_slot: (fn) => fn(),
          is_stopped: () => false,
        }),
      ]);

      expect(counters).toEqual({ success: 1, failed: 1 });
      expect(created_logs).toHaveLength(2);
      expect(created_logs.map((l) => l.log_status).sort()).toEqual(['failed', 'success']);
    });
  });
});
