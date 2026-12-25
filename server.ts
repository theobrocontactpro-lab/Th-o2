import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server as SocketIOServer } from 'socket.io';
import { GameEngine } from './server/gameEngine.ts';
import { StationEngine } from './server/stationEngine.ts';
import type { AckResult, GameId, RoomSettings, StrokePoint } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 1_500_000, // 1.5 MB ceiling for compressed base64 images
    pingInterval: 15_000,
    pingTimeout: 25_000,
    perMessageDeflate: false,
  });

  const engine = new GameEngine({
    onBroadcastRoom: (room) => {
      const players = engine.buildPlayersPublic(room);
      for (const member of engine.getRoomPlayers(room)) {
        io.to(member.socketId).emit('room:state', engine.buildPublicState(room, member.playerId, players));
      }
      for (const specSocketId of engine.getRoomSpectators(room)) {
        io.to(specSocketId).emit('room:state', engine.buildPublicState(room, '__tv__', players));
      }
    },
    onEmitStrokePreview: (roomCode, senderPlayerId, color, points: StrokePoint[]) => {
      const room = engine.getRoom(roomCode);
      if (!room) return;
      for (const member of engine.getRoomPlayers(room)) {
        if (member.playerId === senderPlayerId) continue;
        io.to(member.socketId).emit('game:faux:stroke-preview', {
          playerId: senderPlayerId,
          color,
          points,
        });
      }
      for (const specSocketId of engine.getRoomSpectators(room)) {
        io.to(specSocketId).emit('game:faux:stroke-preview', {
          playerId: senderPlayerId,
          color,
          points,
        });
      }
    },
    onEmitRoomNotice: (roomCode, message, tone = 'info') => {
      const room = engine.getRoom(roomCode);
      if (!room) return;
      for (const member of engine.getRoomPlayers(room)) {
        io.to(member.socketId).emit('room:notice', { message, tone });
      }
      for (const specSocketId of engine.getRoomSpectators(room)) {
        io.to(specSocketId).emit('room:notice', { message, tone });
      }
    },
    onEmitReaction: (roomCode, event) => {
      const room = engine.getRoom(roomCode);
      if (!room) return;
      for (const member of engine.getRoomPlayers(room)) {
        io.to(member.socketId).emit('room:reaction', event);
      }
      for (const specSocketId of engine.getRoomSpectators(room)) {
        io.to(specSocketId).emit('room:reaction', event);
      }
    },
    onEmitChat: (roomCode, event) => {
      const room = engine.getRoom(roomCode);
      if (!room) return;
      for (const member of engine.getRoomPlayers(room)) {
        io.to(member.socketId).emit('room:chat', event);
      }
      for (const specSocketId of engine.getRoomSpectators(room)) {
        io.to(specSocketId).emit('room:chat', event);
      }
    },
  });

  const station = new StationEngine({
    onBroadcastRoom: (room) => {
      const meta = station.computeRoomBroadcastMeta(room);
      for (const member of station.getRoomPlayers(room)) {
        if (member.isBot || !member.connected) continue;
        io.to(member.socketId).emit('station:state', station.buildPublicState(room, member.id, meta));
      }
    },
    onBroadcastPositions: (room) => {
      const players = station.getRoomPlayers(room);
      let aliveTuples: ReturnType<typeof station.buildPositionTuples> | null = null;
      let allTuples: ReturnType<typeof station.buildPositionTuples> | null = null;
      for (const member of players) {
        if (member.isBot || !member.connected) continue;
        const payload = member.alive
          ? (aliveTuples ??= station.buildPositionTuples(room, false))
          : (allTuples ??= station.buildPositionTuples(room, true));
        io.to(member.socketId).volatile.emit('station:pos', payload);
      }
    },
    onEmitNotice: (roomCode, message, tone = 'info') => {
      const room = station.getRoom(roomCode);
      if (!room) return;
      for (const member of station.getRoomPlayers(room)) {
        if (member.isBot || !member.connected) continue;
        io.to(member.socketId).emit('station:notice', { message, tone });
      }
    },
  });

  io.on('connection', (socket) => {
    const safeAck = (cb: unknown, res: AckResult<unknown>) => {
      if (typeof cb === 'function') cb(res);
    };

    socket.on('room:create', (payload, cb) => {
      const result = engine.createRoom(socket.id, payload || {});
      if (!result.ok) {
        return safeAck(cb, { ok: false, error: result.error });
      }
      safeAck(cb, { ok: true, data: result });
    });

    socket.on('room:join', (payload, cb) => {
      const result = engine.joinRoom(socket.id, payload || {});
      if (!result.ok) {
        return safeAck(cb, { ok: false, error: result.error });
      }
      safeAck(cb, { ok: true, data: result });
    });

    socket.on('room:rejoin', (payload, cb) => {
      const result = engine.rejoinRoom(socket.id, payload || {});
      if (!result.ok) {
        return safeAck(cb, { ok: false, error: result.error });
      }
      safeAck(cb, { ok: true, data: result });
    });

    socket.on('room:leave', (cb) => {
      engine.leaveRoom(socket.id);
      safeAck(cb, { ok: true });
    });

    socket.on('room:update-profile', (payload, cb) => {
      safeAck(cb, engine.updateProfile(socket.id, payload || {}));
    });

    socket.on('room:update-settings', (patch: Partial<RoomSettings>, cb) => {
      safeAck(cb, engine.updateSettings(socket.id, patch || {}));
    });

    socket.on('room:add-custom', (payload, cb) => {
      safeAck(cb, engine.addCustomContent(socket.id, payload || {}));
    });

    socket.on('room:remove-custom', (payload, cb) => {
      safeAck(cb, engine.removeCustomContent(socket.id, payload || {}));
    });

    socket.on('room:reset-scores', (cb) => {
      safeAck(cb, engine.resetScores(socket.id));
    });

    socket.on('room:return-lobby', (cb) => {
      safeAck(cb, engine.returnToLobby(socket.id));
    });

    socket.on('room:roulette', (cb) => {
      safeAck(cb, engine.startRoulette(socket.id));
    });

    socket.on('room:add-bot', (cb) => {
      safeAck(cb, engine.addBot(socket.id));
    });

    socket.on('room:remove-bot', (payload: { botId?: string }, cb) => {
      safeAck(cb, engine.removeBot(socket.id, String(payload?.botId || '')));
    });

    socket.on('room:join-tv', (payload: { roomCode?: string }, cb) => {
      const result = engine.joinTvSpectator(socket.id, payload?.roomCode);
      if (!result.ok) {
        return safeAck(cb, { ok: false, error: result.error });
      }
      safeAck(cb, { ok: true, data: result });
    });

    socket.on('room:leave-tv', (cb) => {
      engine.leaveTvSpectator(socket.id);
      safeAck(cb, { ok: true });
    });

    socket.on('room:reaction', (payload: { emoji?: unknown }, cb) => {
      safeAck(cb, engine.sendReaction(socket.id, payload?.emoji));
    });

    socket.on('room:chat', (payload: { text?: unknown }, cb) => {
      safeAck(cb, engine.sendLobbyChat(socket.id, payload?.text));
    });

    socket.on('room:tournament-start', (payload: { totalStages?: unknown; mode?: unknown }, cb) => {
      safeAck(cb, engine.startTournament(socket.id, payload || {}));
    });

    socket.on('room:tournament-next', (cb) => {
      safeAck(cb, engine.advanceTournament(socket.id));
    });

    socket.on('game:start', (payload: { gameId?: GameId }, cb) => {
      safeAck(cb, engine.startGame(socket.id, payload?.gameId));
    });

    socket.on('game:next-round', (cb) => {
      safeAck(cb, engine.nextRound(socket.id));
    });

    // Game 1: Le Faux Artiste
    socket.on('game:faux:skip-reveal', (cb) => {
      safeAck(cb, engine.fauxSkipRoleReveal(socket.id));
    });

    socket.on('game:faux:stroke-preview', (payload: { points?: unknown }) => {
      engine.fauxStrokePreview(socket.id, payload?.points);
    });

    socket.on('game:faux:stroke-commit', (payload: { points?: unknown }, cb) => {
      safeAck(cb, engine.fauxStrokeCommit(socket.id, payload?.points));
    });

    socket.on('game:faux:vote', (payload: { targetPlayerId?: string }, cb) => {
      safeAck(cb, engine.fauxCastVote(socket.id, String(payload?.targetPlayerId || '')));
    });

    socket.on('game:faux:guess', (payload: { guess?: unknown }, cb) => {
      safeAck(cb, engine.fauxSubmitGuess(socket.id, payload?.guess));
    });

    // Game 2: Le Spectre
    socket.on('game:spectre:clue', (payload: { mode: 'text' | 'oral'; clue?: unknown }, cb) => {
      safeAck(cb, engine.spectreSubmitClue(socket.id, payload || { mode: 'oral' }));
    });

    socket.on('game:spectre:guess', (payload: { value?: unknown }, cb) => {
      safeAck(cb, engine.spectreSubmitGuess(socket.id, payload?.value));
    });

    // Game 3: Méga Bourse
    socket.on('game:bourse:draft', (payload, cb) => {
      safeAck(cb, engine.bourseUpdateDraft(socket.id, payload || {}));
    });

    socket.on('game:bourse:spotlight', (payload: { index?: number }, cb) => {
      safeAck(cb, engine.bourseSetSpotlight(socket.id, Number(payload?.index ?? 0)));
    });

    socket.on('game:bourse:start-voting', (cb) => {
      safeAck(cb, engine.bourseStartVoting(socket.id));
    });

    socket.on('game:bourse:vote', (payload: { aliasId?: string }, cb) => {
      safeAck(cb, engine.bourseCastVote(socket.id, String(payload?.aliasId || '')));
    });

    socket.on('game:bourse:reveal-next', (cb) => {
      safeAck(cb, engine.bourseRevealNext(socket.id));
    });

    // Game 4: Qui de nous ?
    socket.on('game:qui:vote', (payload: { targetPlayerId?: string }, cb) => {
      safeAck(cb, engine.quiCastVote(socket.id, String(payload?.targetPlayerId || '')));
    });

    // Game 5: La Question (Vérité ou Gage)
    socket.on('game:question:idea', (cb) => {
      safeAck(cb, engine.questionGetIdea(socket.id));
    });

    socket.on('game:question:submit', (payload: { question?: unknown }, cb) => {
      safeAck(cb, engine.questionSubmitQuestion(socket.id, payload?.question));
    });

    socket.on('game:question:choose', (payload: { choice?: unknown; answerText?: unknown }, cb) => {
      safeAck(cb, engine.questionChooseAction(socket.id, payload || {}));
    });

    socket.on('game:question:validate', (payload: { accepted?: unknown }, cb) => {
      safeAck(cb, engine.questionValidate(socket.id, payload?.accepted));
    });

    // Game 6: Téléphone Cassé (L'Histoire sans fin)
    socket.on('game:arabe:submit', (payload: { text?: unknown }, cb) => {
      safeAck(cb, engine.arabeSubmitSegment(socket.id, payload?.text));
    });

    socket.on('game:arabe:reveal-next', (cb) => {
      safeAck(cb, engine.arabeRevealNext(socket.id));
    });

    socket.on('game:arabe:vote', (payload: { storyId?: string }, cb) => {
      safeAck(cb, engine.arabeCastVote(socket.id, String(payload?.storyId || '')));
    });

    // Game 7: Choc des Mots
    socket.on('game:choc:submit', (payload: { word?: unknown }, cb) => {
      safeAck(cb, engine.chocSubmitWord(socket.id, payload?.word));
    });

    socket.on('game:choc:rate', (payload: { entryId?: string; rating?: unknown }, cb) => {
      safeAck(cb, engine.chocRateEntry(socket.id, payload || {}));
    });

    // Station Zéro (Social Deduction Game)
    socket.on('station:create', (payload, cb) => safeAck(cb, station.createRoom(socket.id, payload || {})));
    socket.on('station:join', (payload, cb) => safeAck(cb, station.joinRoom(socket.id, payload || {})));
    socket.on('station:rejoin', (payload, cb) => safeAck(cb, station.rejoinRoom(socket.id, payload || {})));
    socket.on('station:leave', (cb) => {
      station.leaveRoom(socket.id);
      safeAck(cb, { ok: true });
    });
    socket.on('station:profile', (payload, cb) => safeAck(cb, station.updateProfile(socket.id, payload || {})));
    socket.on('station:ready', (payload, cb) => safeAck(cb, station.toggleReady(socket.id, payload?.ready)));
    socket.on('station:settings', (payload, cb) => safeAck(cb, station.updateSettings(socket.id, payload || {})));
    socket.on('station:add-bot', (cb) => safeAck(cb, station.addBot(socket.id)));
    socket.on('station:remove-bot', (payload, cb) => safeAck(cb, station.removeBot(socket.id, String(payload?.botId || ''))));
    socket.on('station:start', (cb) => safeAck(cb, station.startGame(socket.id)));
    socket.on('station:return-lobby', (cb) => safeAck(cb, station.returnToLobby(socket.id)));
    socket.on('station:input', (payload) => station.setInput(socket.id, payload || {}));
    socket.on('station:mission:complete', (payload, cb) => safeAck(cb, station.completeMission(socket.id, payload || {})));
    socket.on('station:kill', (payload, cb) => safeAck(cb, station.attemptKill(socket.id, payload || {})));
    socket.on('station:sabotage:trigger', (payload, cb) => safeAck(cb, station.triggerSabotage(socket.id, payload || {})));
    socket.on('station:sabotage:repair', (payload, cb) => safeAck(cb, station.repairSabotage(socket.id, payload || {})));
    socket.on('station:report', (cb) => safeAck(cb, station.reportBody(socket.id)));
    socket.on('station:emergency', (cb) => safeAck(cb, station.callEmergency(socket.id)));
    socket.on('station:chat', (payload, cb) => safeAck(cb, station.sendChat(socket.id, payload || {})));
    socket.on('station:vote', (payload, cb) => safeAck(cb, station.castVote(socket.id, payload || {})));
    socket.on('station:skip-discussion', (cb) => safeAck(cb, station.skipDiscussion(socket.id)));

    socket.on('disconnect', () => {
      engine.handleDisconnect(socket.id);
      station.handleDisconnect(socket.id);
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/avatars/:roomCode/:playerId', (req, res) => {
    const avatar = engine.getPlayerAvatar(req.params.roomCode, req.params.playerId);
    if (!avatar) {
      return res.status(404).end();
    }
    const etag = `"v${avatar.version}"`;
    res.setHeader('Content-Type', avatar.mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }
    return res.send(avatar.buffer);
  });

  app.get('/api/station-avatars/:roomCode/:playerId', (req, res) => {
    const avatar = station.getPlayerAvatar(req.params.roomCode, req.params.playerId);
    if (!avatar) {
      return res.status(404).end();
    }
    const etag = `"sz-v${avatar.version}"`;
    res.setHeader('Content-Type', avatar.mime);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('ETag', etag);
    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }
    return res.send(avatar.buffer);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JEUX1THEODORE server listening on http://localhost:${PORT}`);
  });

  const shutdown = () => {
    engine.dispose();
    station.dispose();
    io.close();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
