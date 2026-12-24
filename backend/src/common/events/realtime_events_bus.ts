import { Global, Injectable, Module } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { DeviceStatusChangedPayload } from '../../types/streams_types';

@Injectable()
export class RealtimeEventsBus {
  private readonly device_status_subject =
    new Subject<DeviceStatusChangedPayload>();

  emit_device_status_changed(payload: DeviceStatusChangedPayload): void {
    this.device_status_subject.next(payload);
  }

  on_device_status_changed(): Observable<DeviceStatusChangedPayload> {
    return this.device_status_subject.asObservable();
  }
}

@Global()
@Module({
  providers: [RealtimeEventsBus],
  exports: [RealtimeEventsBus],
})
export class RealtimeEventsModule {}
