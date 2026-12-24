import { Controller, Post } from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  Permissions,
} from '../../common/decorators/auth_decorators';
import { StreamTicketResponse } from '../../types/streams_types';
import { StreamTicketService } from './stream_ticket_service';

@Controller('streams')
export class StreamsController {
  constructor(private readonly stream_ticket_service: StreamTicketService) {}

  /**
   * [API #24] POST /api/v1/streams/tickets (201 Created)
   * Cấp vé dùng 1 lần (TTL = 60s) trên RAM để trình duyệt mở WebSocket `/ws/streams`
   * mà không cần lưu hay đọc JWT từ `localStorage`.
   */
  @Post('tickets')
  @Permissions('streams.read')
  issue_stream_ticket(
    @CurrentUser() current_user: AuthenticatedUser,
  ): StreamTicketResponse {
    return this.stream_ticket_service.issue_ticket({
      user_id: current_user.user_id,
      username: current_user.username,
      permissions: current_user.role.permissions,
    });
  }
}
