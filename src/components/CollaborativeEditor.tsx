import { useEffect, useRef, useState } from 'react';
import Editor, { Monaco } from '@monaco-editor/react';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import { MonacoBinding } from 'y-monaco';
import { editor } from 'monaco-editor';

interface CollaborativeEditorProps {
  roomId: string;
  username: string;
  userColor: string;
}

const CollaborativeEditor = ({ roomId, username, userColor }: CollaborativeEditorProps) => {
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [connectedUsers, setConnectedUsers] = useState<Array<{ name: string; color: string }>>([]);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const providerRef = useRef<WebsocketProvider | null>(null);
  const knownClients = useRef(new Set<number>());
  const masterStyleRef = useRef<HTMLStyleElement | null>(null);

  // Function to inject CSS variables for a specific client
  const injectClientVariables = (clientId: number, name: string, color: string) => {
    const styleId = `yjs-vars-${clientId}`;

    // Skip if already exists
    if (document.getElementById(styleId)) return;

    const style = document.createElement('style');
    style.id = styleId;
    style.innerHTML = `
      .yRemoteSelection-${clientId},
      .yRemoteSelectionHead-${clientId} {
        --yjs-color: ${color};
        --yjs-name: "${name}";
      }
    `;

    document.head.appendChild(style);
  };

  const handleEditorDidMount = (editor: editor.IStandaloneCodeEditor, monaco: Monaco) => {
    editorRef.current = editor;

    // Create single master stylesheet (only once)
    if (!masterStyleRef.current) {
      const masterStyle = document.createElement('style');
      masterStyle.id = 'yjs-master-styles';
      masterStyle.innerHTML = `
        [class*="yRemoteSelection-"] {
          background-color: color-mix(in srgb, var(--yjs-color) 33%, transparent);
        }
        
        [class*="yRemoteSelectionHead-"] {
          border-left: 2px solid var(--yjs-color);
          border-top: 2px solid var(--yjs-color);
          border-bottom: 2px solid var(--yjs-color);
        }
        
        [class*="yRemoteSelectionHead-"]::after {
          content: var(--yjs-name);
          position: absolute;
          top: -1.5em;
          left: -2px;
          background-color: var(--yjs-color);
          color: white;
          padding: 2px 6px;
          font-size: 12px;
          border-radius: 4px;
          white-space: nowrap;
        }
      `;
      document.head.appendChild(masterStyle);
      masterStyleRef.current = masterStyle;
    }

    const doc = new Y.Doc();
    const provider = new WebsocketProvider('ws://localhost:8080', `collaborative-editor-${roomId}`, doc);
    providerRef.current = provider;
    console.log('provider:', providerRef.current);
    const type = doc.getText('monaco');

    provider.on('status', (event: { status: string }) => {
      setIsConnected(event.status === 'connected');
    });

    provider.awareness.setLocalStateField('user', {
      name: username,
      color: userColor
    });

    provider.awareness.on('update', () => {
      const states = Array.from(provider.awareness.getStates().entries());
      const users: Array<{ name: string; color: string }> = [];

      states.forEach(([clientId, state]: any) => {
        if (!state.user) return;

        const { name, color } = state.user;
        users.push({ name, color });

        // Only inject CSS variables for NEW clients
        if (!knownClients.current.has(clientId)) {
          knownClients.current.add(clientId);
          injectClientVariables(clientId, name, color);
        }
      });

      setConnectedUsers(users);
    });

    const binding = new MonacoBinding(type, editorRef.current.getModel()!, new Set([editorRef.current]), provider.awareness);
    bindingRef.current = binding;
  };

  useEffect(() => {
    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
      }
      if (providerRef.current) {
        providerRef.current.destroy();
      }
      // Clean up master stylesheet
      if (masterStyleRef.current) {
        masterStyleRef.current.remove();
        masterStyleRef.current = null;
      }
      // Clear known clients
      knownClients.current.clear();
    };
  }, []);

  return (
    <div className='flex flex-col h-full'>
      <div className='bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between'>
        <div className='flex items-center gap-3'>
          <div className='flex items-center gap-2'>
            <div className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500' : 'bg-gray-400'}`} />
            <span className='text-sm font-medium text-gray-700'>{isConnected ? 'Connected' : 'Connecting...'}</span>
          </div>
          <span className='text-sm text-gray-500'>Room: {roomId}</span>
        </div>
        <div className='flex items-center gap-2'>
          {connectedUsers.map((user, index) => (
            <div key={index} className='flex items-center gap-2 bg-gray-100 px-3 py-1 rounded-full'>
              <div className='w-3 h-3 rounded-full' style={{ backgroundColor: user.color }} />
              <span className='text-sm text-gray-700'>{user.name}</span>
            </div>
          ))}
        </div>
      </div>
      <div className='flex-1'>
        <Editor
          height='100%'
          defaultLanguage='javascript'
          defaultValue='// Start typing to collaborate with others...'
          theme='vs-dark'
          onMount={handleEditorDidMount}
          options={{
            minimap: { enabled: false },
            fontSize: 14,
            wordWrap: 'on',
            automaticLayout: true
          }}
        />
      </div>
    </div>
  );
};

export default CollaborativeEditor;
