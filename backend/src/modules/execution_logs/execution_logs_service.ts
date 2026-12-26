import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { build_date_range_filter } from '../../common/dto/pagination_query.dto';
import { PaginatedList } from '../../types/devices_types';
import { QueryExecutionLogsDto } from './dto/query-execution-logs.dto';
import {
  ExecutionLog,
  ExecutionLogDocument,
} from './schemas/execution_log_schema';

const LOG_PROJECTION =
  '_id job_id device_id script_id loop_index step_order action_type log_status duration_ms message error_detail createdAt';

@Injectable()
export class ExecutionLogsService {
  constructor(
    @InjectModel(ExecutionLog.name)
    private readonly log_model: Model<ExecutionLogDocument>,
  ) {}

  async find_all(
    query: QueryExecutionLogsDto,
  ): Promise<PaginatedList<Record<string, unknown>>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const filter: Record<string, unknown> = {};

    if (query.job_id) filter.job_id = new Types.ObjectId(query.job_id);
    if (query.device_id) filter.device_id = new Types.ObjectId(query.device_id);
    if (query.script_id) filter.script_id = new Types.ObjectId(query.script_id);
    if (query.log_status) filter.log_status = query.log_status;

    if (query.keyword?.trim()) {
      const escaped = query.keyword
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.message = { $regex: escaped, $options: 'i' };
    }

    const date_range = build_date_range_filter(query.from_date, query.to_date);
    if (date_range) filter.createdAt = date_range;

    const [raw_items, total] = await Promise.all([
      this.log_model
        .find(filter)
        .select(LOG_PROJECTION)
        .populate('device_id', '_id slot_number name ip_address')
        .populate('job_id', '_id ID job_type')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.log_model.countDocuments(filter),
    ]);

    const items = raw_items.map((row) => {
      const dev_pop = row.device_id as unknown as {
        _id: Types.ObjectId;
        slot_number: number | null;
        name: string;
        ip_address?: string;
      } | null;
      const job_pop = row.job_id as unknown as {
        _id: Types.ObjectId;
        ID?: string;
        job_type?: string;
      } | null;

      return {
        _id: row._id,
        job_id: job_pop?._id ?? row.job_id,
        job_code: job_pop?.ID ?? null,
        device: dev_pop
          ? {
              _id: dev_pop._id,
              slot_number: dev_pop.slot_number ?? null,
              name: dev_pop.name ?? 'Thiết bị',
            }
          : null,
        script_id: row.script_id,
        loop_index: row.loop_index,
        step_order: row.step_order,
        action_type: row.action_type,
        log_status: row.log_status,
        duration_ms: row.duration_ms,
        message: row.message,
        error_detail: row.error_detail,
        createdAt: row.createdAt,
      };
    });

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    };
  }
}
