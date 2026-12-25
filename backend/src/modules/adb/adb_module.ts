import { Module } from '@nestjs/common';
import { AdbBlacklistGuard } from './adb_blacklist_guard';
import { AdbDaemonBootstrapper } from './adb_daemon_bootstrapper';
import { AdbInputExecutor } from './adb_input_executor';
import { AdbManagerService } from './adb_manager_service';
import { AdbScrcpyTunnel } from './adb_scrcpy_tunnel';
import { AdbSmartSocketClient } from './adb_smart_socket_client';
import { ScrcpyFocusSessionManager } from './scrcpy_focus_session_manager';

@Module({
  providers: [
    AdbBlacklistGuard,
    AdbDaemonBootstrapper,
    AdbSmartSocketClient,
    AdbManagerService,
    AdbInputExecutor,
    AdbScrcpyTunnel,
    ScrcpyFocusSessionManager,
  ],
  exports: [
    AdbBlacklistGuard,
    AdbDaemonBootstrapper,
    AdbSmartSocketClient,
    AdbManagerService,
    AdbInputExecutor,
    AdbScrcpyTunnel,
    ScrcpyFocusSessionManager,
  ],
})
export class AdbModule {}
