import { useState } from 'react';
import UserSetup from './components/UserSetup';
import CollaborativeEditor from './components/CollaborativeEditor';

function App() {
  const [user, setUser] = useState<{ username: string; color: string; roomId: string } | null>(null);

  const handleJoin = (username: string, color: string, roomId: string) => {
    setUser({ username, color, roomId });
  };

  if (!user) {
    return <UserSetup onJoin={handleJoin} />;
  }

  return (
    <div className="h-screen flex flex-col">
      <CollaborativeEditor
        roomId={user.roomId}
        username={user.username}
        userColor={user.color}
      />
    </div>
  );
}

export default App;
