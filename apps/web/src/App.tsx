import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AdminAuthProvider } from "./context/AdminAuthContext";
import { SessionProvider } from "./context/SessionContext";
import { RequireMaster, RequirePermission } from "./components/admin/AdminGuard";
import { Home2Layout } from "./home2/Home2Layout";
import { HomePage2 } from "./home2/HomePage2";

/*
 * Всё, кроме главной (Home2Layout/HomePage2), грузится через lazy() —
 * админка, архивный /classic и второстепенные страницы (checkout, career,
 * privacy и т.д.) раньше попадали в один общий бандл со стартовой страницей,
 * хотя нужны только части посетителей. lazy() выносит их в отдельные чанки,
 * которые скачиваются по требованию — уменьшает объём JS, который грузится
 * и парсится при самом первом заходе на сайт (см. "неиспользуемый JS").
 */
const AdminLayout = lazy(() => import("./layouts/AdminLayout").then((m) => ({ default: m.AdminLayout })));
const AdminIndexRedirect = lazy(() =>
  import("./components/admin/AdminIndexRedirect").then((m) => ({ default: m.AdminIndexRedirect })),
);
const AdminLoginPage = lazy(() =>
  import("./pages/admin/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })),
);
const AdminMenuPage = lazy(() => import("./pages/admin/AdminMenuPage").then((m) => ({ default: m.AdminMenuPage })));
const AdminPrivacyPage = lazy(() =>
  import("./pages/admin/AdminPrivacyPage").then((m) => ({ default: m.AdminPrivacyPage })),
);
const AdminIikoPage = lazy(() => import("./pages/admin/AdminIikoPage").then((m) => ({ default: m.AdminIikoPage })));
const AdminSliderPage = lazy(() =>
  import("./pages/admin/AdminSliderPage").then((m) => ({ default: m.AdminSliderPage })),
);
const AdminReviewsPage = lazy(() =>
  import("./pages/admin/AdminReviewsPage").then((m) => ({ default: m.AdminReviewsPage })),
);
const AdminCareerPage = lazy(() =>
  import("./pages/admin/AdminCareerPage").then((m) => ({ default: m.AdminCareerPage })),
);
const AdminUsersPage = lazy(() =>
  import("./pages/admin/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage })),
);

const AppLayout = lazy(() => import("./layouts/AppLayout").then((m) => ({ default: m.AppLayout })));
const HomePage = lazy(() => import("./pages/HomePage").then((m) => ({ default: m.HomePage })));

const AboutPage = lazy(() => import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })));
const CareerPage = lazy(() => import("./pages/CareerPage").then((m) => ({ default: m.CareerPage })));
const CheckoutPage = lazy(() => import("./pages/CheckoutPage").then((m) => ({ default: m.CheckoutPage })));
const InfoPage = lazy(() => import("./pages/InfoPage").then((m) => ({ default: m.InfoPage })));
const LocationPage = lazy(() => import("./pages/LocationPage").then((m) => ({ default: m.LocationPage })));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })));
const OrderStatusPage = lazy(() =>
  import("./pages/OrderStatusPage").then((m) => ({ default: m.OrderStatusPage })),
);
const PrivacyPage = lazy(() => import("./pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage })));
const PromotionsPage = lazy(() => import("./pages/PromotionsPage").then((m) => ({ default: m.PromotionsPage })));
const SlidePromoPage = lazy(() => import("./pages/SlidePromoPage").then((m) => ({ default: m.SlidePromoPage })));

const routerBasename = import.meta.env.BASE_URL.replace(/\/$/, "");

export function App() {
  return (
    <BrowserRouter basename={routerBasename || undefined}>
    <AdminAuthProvider>
    <SessionProvider>
        <Suspense fallback={null}>
        <Routes>
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminIndexRedirect />} />
            <Route
              path="slider"
              element={
                <RequirePermission scope="slider">
                  <AdminSliderPage />
                </RequirePermission>
              }
            />
            <Route
              path="menu"
              element={
                <RequirePermission scope="menu">
                  <AdminMenuPage />
                </RequirePermission>
              }
            />
            <Route
              path="iiko"
              element={
                <RequirePermission scope="menu">
                  <AdminIikoPage />
                </RequirePermission>
              }
            />
            <Route
              path="reviews"
              element={
                <RequirePermission scope="reviews">
                  <AdminReviewsPage />
                </RequirePermission>
              }
            />
            <Route
              path="career"
              element={
                <RequirePermission scope="career">
                  <AdminCareerPage />
                </RequirePermission>
              }
            />
            <Route
              path="privacy"
              element={
                <RequirePermission scope="privacy">
                  <AdminPrivacyPage />
                </RequirePermission>
              }
            />
            <Route
              path="users"
              element={
                <RequireMaster>
                  <AdminUsersPage />
                </RequireMaster>
              }
            />
          </Route>
          {/* Архив прежней главной/дизайна — доступен по /classic, больше не основной маршрут. */}
          <Route path="/classic" element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="promotions" element={<PromotionsPage />} />
            <Route path="career" element={<CareerPage />} />
            <Route
              path="franchise"
              element={
                <InfoPage title="Франшиза" description="Раздел в разработке. Условия партнёрства FIRE FOOD." />
              }
            />
            <Route path="about" element={<AboutPage />} />
            <Route path="location" element={<LocationPage />} />
            <Route path="promo/:slideId" element={<SlidePromoPage />} />
            <Route path="cart" element={<Navigate to="/classic/checkout" replace />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="privacy" element={<PrivacyPage />} />
            <Route path="order/:id" element={<OrderStatusPage />} />
            <Route path="order/success" element={<OrderStatusPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          {/* home2 — теперь основной дизайн сайта. */}
          <Route element={<Home2Layout />}>
            <Route index element={<HomePage2 />} />
            {/* Страницы под поисковые запросы: главная, промотанная к категории (SEO-тексты — apps/api-php/seo.php). */}
            <Route path="shaurma" element={<HomePage2 focusCategoryId="cat-shawarma" />} />
            <Route path="doner" element={<HomePage2 focusCategoryId="cat-doner" />} />
            <Route path="lavash-dog" element={<HomePage2 focusCategoryId="cat-lavash-dogs" />} />
            <Route path="dostavka-shaurmy" element={<HomePage2 focusCategoryId="cat-shawarma" />} />
            <Route path="promotions" element={<PromotionsPage />} />
            <Route path="career" element={<CareerPage />} />
            <Route
              path="franchise"
              element={
                <InfoPage title="Франшиза" description="Раздел в разработке. Условия партнёрства FIRE FOOD." />
              }
            />
            <Route path="about" element={<AboutPage />} />
            <Route path="location" element={<LocationPage />} />
            <Route path="promo/:slideId" element={<SlidePromoPage />} />
            <Route path="cart" element={<Navigate to="/checkout" replace />} />
            <Route path="checkout" element={<CheckoutPage />} />
            <Route path="privacy" element={<PrivacyPage />} />
            <Route path="order/:id" element={<OrderStatusPage />} />
            <Route path="order/success" element={<OrderStatusPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </Suspense>
    </SessionProvider>
    </AdminAuthProvider>
    </BrowserRouter>
  );
}
