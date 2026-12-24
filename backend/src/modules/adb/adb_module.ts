import { Module } from '@nestjs/common';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbManagerService } from './adb_manager_service';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

@Module({
  providers: [AdbBlacklistGuard, AdbSmartSocketClient, AdbManagerService],
  exports: [AdbBlacklistGuard, AdbSmartSocketClient, AdbManagerService],
})
export class AdbModule {}
