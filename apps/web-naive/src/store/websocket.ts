/* eslint-disable prettier/prettier */
import type { SocketMsgBean } from '#/model';

import { ref } from 'vue';
import { useWebSocket } from 'vue-hooks-plus';

import { useAppConfig } from '@vben/hooks';

import { defineStore } from 'pinia';

/** useWebSocket 的返回类型（包未直接导出，用 ReturnType 推导） */
type WebSocketInstance = ReturnType<typeof useWebSocket>;

/** 业务消息回调 */
type MessageHandler = (payload: SocketMsgBean) => void;
/** 连接事件回调（open/close/error 的原始事件对象） */
type RawHandler = (payload: any) => void;
type Handler = MessageHandler | RawHandler;

/** 内置连接事件主题（与业务消息主题共用一套发布订阅） */
export const WsTopic = {
  /** 订阅全部业务消息，适合日志/调试 */
  ALL: '*',
  OPEN: '__open__',
  CLOSE: '__close__',
  ERROR: '__error__',
} as const;

const { apiURL } = useAppConfig(import.meta.env, import.meta.env.PROD);

/**
 * WebSocket store —— 纯发布订阅（pub/sub）模型。
 *
 * - 全应用只建立一条连接；业务方按 `SocketMsgBean.types` 订阅自己关心的消息，彼此解耦，
 *   新增消息类型无需改动公共处理函数。
 * - `subscribe(topic, handler)` 返回取消订阅函数，组件卸载时执行即可。
 * - 连接状态（open/close/error）同样作为主题发布：WsTopic.OPEN / CLOSE / ERROR。
 *
 * 本 store 不暴露 latestMessage 等旧接口，所有消息接收统一走订阅。
 */
export const useWebSocketStore = defineStore('websocket', () => {
  const readyState = ref<number | undefined>(undefined);
  const isConnected = ref(false);
  let sendFn: undefined | WebSocket['send'];
  const host = `${apiURL}/websocket/`;

  /** 当前连接实例，重复初始化 / $reset 时用于释放旧连接 */
  let wsResult: null | WebSocketInstance = null;

  /** 主题 -> 订阅者集合 */
  const subscribers = new Map<string, Set<Handler>>();

  /**
   * 发布消息到指定主题。
   * 单个订阅者出错被隔离，不影响其它订阅者。
   */
  function publish(topic: string, payload: any) {
    const handlers = subscribers.get(topic);
    if (!handlers || handlers.size === 0) return;
    for (const handler of handlers) {
      try {
        (handler as RawHandler)(payload);
      } catch (error) {
        console.error(`[WebSocket] 订阅者处理主题 ${topic} 时出错`, error);
      }
    }
  }

  /**
   * 订阅主题，返回取消订阅函数。
   *
   * @param topic   主题名：业务消息为 `SocketMsgBean.types`（如 gbOnline），
   *                连接事件用 WsTopic.OPEN / CLOSE / ERROR，全部消息用 WsTopic.ALL。
   * @param handler 回调：业务消息收到 SocketMsgBean，连接事件收到原始事件。
   */
  function subscribe(topic: string, handler: Handler): () => void {
    let handlers = subscribers.get(topic);
    if (!handlers) {
      handlers = new Set<Handler>();
      subscribers.set(topic, handlers);
    }
    handlers.add(handler);
    return () => unsubscribe(topic, handler);
  }

  /** 订阅全部业务消息 */
  function subscribeAll(handler: MessageHandler): () => void {
    return subscribe(WsTopic.ALL, handler);
  }

  /** 取消订阅：不传 handler 则清空该主题全部订阅 */
  function unsubscribe(topic: string, handler?: Handler) {
    if (!handler) {
      subscribers.delete(topic);
      return;
    }
    const handlers = subscribers.get(topic);
    if (!handlers) return;
    handlers.delete(handler);
    if (handlers.size === 0) subscribers.delete(topic);
  }

  /** 收到 WebSocket 消息：解析为 SocketMsgBean 后按 types 分发 + ALL 广播 */
  function handleMessage(message: MessageEvent) {
    if (!message || !message.data) return;
    let bean: SocketMsgBean;
    try {
      bean = JSON.parse(message.data) as SocketMsgBean;
    } catch (error) {
      console.error(
        '[WebSocket] 消息不是合法 JSON，已忽略:',
        message.data,
        error,
      );
      return;
    }
    if (!bean || !bean.types) return;
    publish(bean.types, bean);
    publish(WsTopic.ALL, bean);
  }

  /** 建立连接；重复调用会先断开旧连接，避免多条 WS 并存导致消息重复分发 */
  function initwebsocket(_token?: any) {
    const array = new Uint32Array(1);
    window.crypto.getRandomValues(array);
    const connectToken = String(array[0]);
    const url = host + connectToken;

    if (wsResult) {
      wsResult.disconnect?.();
      wsResult = null;
    }

    const result = useWebSocket(url, {
      onMessage: (message) => handleMessage(message),
      onOpen: (event) => {
        isConnected.value = true;
        readyState.value = 1;
        publish(WsTopic.OPEN, event);
      },
      onClose: (event) => {
        isConnected.value = false;
        readyState.value = 3;
        publish(WsTopic.CLOSE, event);
      },
      onError: (event) => publish(WsTopic.ERROR, event),
    });
    wsResult = result;
    readyState.value = result.readyState.value;
    sendFn = result.sendMessage;
    isConnected.value = result.readyState.value === 1;
  }

  /** 强制重连：断开当前连接，由调用方再次 initwebsocket */
  function refreshWebSocket() {
    wsResult?.disconnect?.();
    wsResult = null;
    isConnected.value = false;
    readyState.value = 3;
  }

  /** 发送消息 */
  function send(payload: any) {
    sendFn?.(payload);
  }

  /** 断开连接并清空所有订阅 */
  function $reset() {
    wsResult?.disconnect?.();
    wsResult = null;
    sendFn = undefined;
    readyState.value = undefined;
    isConnected.value = false;
    subscribers.clear();
  }

  return {
    $reset,
    // 连接管理
    initwebsocket,
    refreshWebSocket,
    send,
    isConnected,
    readyState,
    // 发布订阅
    subscribe,
    subscribeAll,
    unsubscribe,
    publish,
  };
});
