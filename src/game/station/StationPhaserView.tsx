import { memo, useEffect, useRef, type MutableRefObject } from 'react';
import Phaser from 'phaser';
import { getSocket } from '../../lib/socket';
import type { StationPositionTuple, StationPublicState } from '../../shared/station/types';
import { StationScene, type NearbyPrompt } from './StationScene';

interface StationPhaserViewProps {
  state: StationPublicState;
  modalOpen: boolean;
  touchVecRef: MutableRefObject<{ dx: number; dy: number }>;
  isSolo?: boolean;
  positionsHandlerRef?: MutableRefObject<((tuples: StationPositionTuple[]) => void) | null>;
  onSendInput: (dx: number, dy: number) => void;
  onNearbyChange: (prompts: {
    interact: NearbyPrompt | null;
    canReport: boolean;
    killTargetId: string | null;
  }) => void;
  onRoomChange?: (roomName: string) => void;
  onInteractKey: () => void;
  onReportKey: () => void;
  onKillKey: () => void;
}

export const StationPhaserView = memo(function StationPhaserView({
  state,
  modalOpen,
  touchVecRef,
  isSolo = false,
  positionsHandlerRef,
  onSendInput,
  onNearbyChange,
  onRoomChange,
  onInteractKey,
  onReportKey,
  onKillKey,
}: StationPhaserViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<StationScene | null>(null);
  const callbacksRef = useRef({
    onSendInput,
    onNearbyChange,
    onRoomChange,
    onInteractKey,
    onReportKey,
    onKillKey,
  });

  useEffect(() => {
    callbacksRef.current = {
      onSendInput,
      onNearbyChange,
      onRoomChange,
      onInteractKey,
      onReportKey,
      onKillKey,
    };
  }, [onSendInput, onNearbyChange, onRoomChange, onInteractKey, onReportKey, onKillKey]);

  useEffect(() => {
    if (!containerRef.current || gameRef.current) return;

    const scene = new StationScene({
      onSendInput: (dx, dy) => callbacksRef.current.onSendInput(dx, dy),
      onNearbyChange: (p) => callbacksRef.current.onNearbyChange(p),
      onRoomChange: (room) => callbacksRef.current.onRoomChange?.(room),
      onInteractKey: () => callbacksRef.current.onInteractKey(),
      onReportKey: () => callbacksRef.current.onReportKey(),
      onKillKey: () => callbacksRef.current.onKillKey(),
    });
    scene.setTouchVectorRef(touchVecRef);
    sceneRef.current = scene;
    if (positionsHandlerRef) {
      positionsHandlerRef.current = (tuples) => scene.applyPositionTuples(tuples);
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      backgroundColor: '#0B1024',
      disableContextMenu: true,
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: '100%',
        height: '100%',
      },
      render: {
        antialias: true,
        pixelArt: false,
        powerPreference: 'high-performance',
      },
      fps: {
        target: 60,
        smoothStep: true,
      },
      scene: [scene],
    });
    gameRef.current = game;

    const socket = !isSolo ? getSocket() : null;
    const onPos = (tuples: StationPositionTuple[]) => {
      if (Array.isArray(tuples)) {
        sceneRef.current?.applyPositionTuples(tuples);
      }
    };
    socket?.on('station:pos', onPos);

    return () => {
      socket?.off('station:pos', onPos);
      scene.setTouchVectorRef(null);
      if (positionsHandlerRef) positionsHandlerRef.current = null;
      sceneRef.current = null;
      game.destroy(true);
      gameRef.current = null;
    };
  }, [isSolo, positionsHandlerRef, touchVecRef]);

  useEffect(() => {
    sceneRef.current?.applyServerState(state);
  }, [state]);

  useEffect(() => {
    sceneRef.current?.setModalOpen(modalOpen);
  }, [modalOpen]);

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 w-full h-full overflow-hidden touch-none select-none"
    />
  );
});
