import { Module } from '@nestjs/common';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbDaemonBootstrapper } from './adb_daemon_bootstrapper';
import { AdbInputExecutor } from './adb_input_executor';
import { AdbManagerService } from './adb_manager_service';
import { AdbSmartSocketClient } from './adb_smart_socket_client';

@Module({
  providers: [
    AdbBlacklistGuard,
    AdbDaemonBootstrapper,
    AdbSmartSocketClient,
    AdbManagerService,
    AdbInputExecutor,
  ],
  exports: [
    AdbBlacklistGuard,
    AdbDaemonBootstrapper,
    AdbSmartSocketClient,
    AdbManagerService,
    AdbInputExecutor,
  ],
})
export class AdbModule {}
