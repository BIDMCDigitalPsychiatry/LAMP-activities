import { useCallback, useEffect, useState } from "react";
import { MotionSource, MotionSourceOptions, SensorError, SensorKind, SensorStatus } from "./motionSource";

// React wrapper around MotionSource. Starts listening while `enabled` is true.
// `kinds` and `options` are read once, when the component mounts.
export function useMotionSensor(enabled: boolean, kinds: SensorKind[], options?: MotionSourceOptions) {
  const [source] = useState(() => new MotionSource(kinds, options));
  const [state, setState] = useState<{ status: SensorStatus; error: SensorError | null }>({
    status: source.status,
    error: source.error,
  });
  const waitingForPermission = state.status === "needs-permission";

  useEffect(() => {
    const update = () => setState({ status: source.status, error: source.error });
    update();
    return source.subscribe(update);
  }, [source]);

  useEffect(() => {
    if (!enabled || waitingForPermission) return;
    source.start();
    return () => source.stop();
  }, [enabled, source, waitingForPermission]);

  const requestPermission = useCallback(() => source.requestPermission(), [source]);

  return { source, status: state.status, error: state.error, requestPermission };
}
