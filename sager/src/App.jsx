import { useEffect } from "react";
import MapView from "./components/MapView.jsx";
import Sidebar from "./components/Sidebar.jsx";
import BottomCounter from "./components/BottomCounter.jsx";
import useDrones from "./store/drones.js";
import "mapbox-gl/dist/mapbox-gl.css";
import { connectWS, disconnectWS } from "./services/ws.js";
import { Layout } from "antd";

const { Sider, Content } = Layout;

export default function App() {
  const init = useDrones((s) => s.init);

 useEffect(() => {
    useDrones.getState().init();
    connectWS();
    return () => disconnectWS();
  }, []);

  return (
    <Layout className="h-screen w-screen bg-neutral-900 text-neutral-100">
      <Sider width={340} className="bg-neutral-900 border-r border-neutral-800">
        <Sidebar />
      </Sider>
      <Layout>
        <Content className="relative">
          <MapView />
          <BottomCounter />
        </Content>
      </Layout>
    </Layout>
  );
}
