// IPC Channel names - no Node.js dependencies
export const IPC = {
  SEND_MESSAGE: 'send-message',
  NEW_CONVERSATION: 'new-conversation',
  LOAD_CONVERSATION: 'load-conversation',
  LIST_CONVERSATIONS: 'list-conversations',
  GET_CONFIG: 'get-config',
  SAVE_CONFIG: 'save-config',
  TOOL_CONFIRM_REQUEST: 'tool-confirmation-request',
  TOOL_CONFIRM_RESPONSE: 'tool-confirmation-response',
  OPEN_IN_BROWSER: 'open-in-browser',
  TOGGLE_WINDOW: 'toggle-window',
  HIDE_WINDOW: 'hide-window',
  SHOW_SETUP: 'show-setup',
  STREAM_CHUNK: 'stream-chunk',
  STREAM_END: 'stream-end',
} as const;
