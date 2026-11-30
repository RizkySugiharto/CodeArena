import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Homepage } from "./components/Homepage.tsx";
import { LoginPage } from "./components/LoginPage.tsx";
import { UserNavbar } from "./components/UserNavbar/UserNavbar.tsx";

function HomePageUser() {
  return (
    <>
      <UserNavbar />
      <main>
        <Homepage />
      </main>
    </>
  );
}

function App() {
  const router = createBrowserRouter([
    {
      path: "/",
      element: <HomePageUser />,
    },
    {
      path: "/login",
      element: <LoginPage />,
    },
    {
      path: "/",
      element: <Homepage />,
    },
  ]);

  return <RouterProvider router={router} />;
}

export default App;
