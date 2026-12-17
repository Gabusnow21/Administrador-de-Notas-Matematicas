package dev.gabus.Config;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private final Map<String, RateBucket> loginBuckets = new ConcurrentHashMap<>();
    private final Map<String, RateBucket> downloadBuckets = new ConcurrentHashMap<>();
    private final Map<String, RateBucket> checkNieBuckets = new ConcurrentHashMap<>();
    private final Map<String, RateBucket> boletaDataBuckets = new ConcurrentHashMap<>();
    private final Map<String, RateBucket> reporteConfigBuckets = new ConcurrentHashMap<>();

    private static final int LOGIN_MAX_REQUESTS = 5;
    private static final int DOWNLOAD_MAX_REQUESTS = 10;
    private static final int CHECK_NIE_MAX_REQUESTS = 20;
    private static final int VERIFY_NIE_MAX_REQUESTS = 5;
    private static final int BOLETA_DATA_MAX_REQUESTS = 20;
    private static final int REPORTE_CONFIG_MAX_REQUESTS = 20;
    private static final long WINDOW_MS = 60_000;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String ip = getClientIp(request);
        String path = request.getRequestURI();

        if (path.matches("/api/auth/login") && "POST".equalsIgnoreCase(request.getMethod())) {
            if (!tryConsume(ip, loginBuckets, LOGIN_MAX_REQUESTS)) {
                sendTooManyRequests(response, "Demasiados intentos de login. Intenta de nuevo en un minuto.");
                return;
            }
        }

        if (path.matches("/api/tickets/download/\\d{8}") && "GET".equalsIgnoreCase(request.getMethod())) {
            if (!tryConsume(ip, downloadBuckets, DOWNLOAD_MAX_REQUESTS)) {
                sendTooManyRequests(response, "Demasiadas descargas. Intenta de nuevo en un minuto.");
                return;
            }
        }

        var verifyMatcher = java.util.regex.Pattern.compile("/api/tickets/verify/(\\d{8})").matcher(path);
        if (verifyMatcher.matches() && "POST".equalsIgnoreCase(request.getMethod())) {
            // Doble limite: por IP (global) y por IP+NIE (anti enumeracion de un NIE).
            boolean okIp = tryConsume(ip, checkNieBuckets, CHECK_NIE_MAX_REQUESTS);
            boolean okNie = tryConsume(ip + "#" + verifyMatcher.group(1), checkNieBuckets, VERIFY_NIE_MAX_REQUESTS);
            if (!okIp || !okNie) {
                sendTooManyRequests(response, "Demasiadas solicitudes. Intenta de nuevo en un minuto.");
                return;
            }
        }

        if (path.matches("/api/tickets/data/\\d{8}") && "GET".equalsIgnoreCase(request.getMethod())) {
            if (!tryConsume(ip, boletaDataBuckets, BOLETA_DATA_MAX_REQUESTS)) {
                sendTooManyRequests(response, "Demasiadas solicitudes. Intenta de nuevo en un minuto.");
                return;
            }
        }

        if (path.matches("/api/tickets/reporte-config/\\d{8}") && "GET".equalsIgnoreCase(request.getMethod())) {
            if (!tryConsume(ip, reporteConfigBuckets, REPORTE_CONFIG_MAX_REQUESTS)) {
                sendTooManyRequests(response, "Demasiadas solicitudes. Intenta de nuevo en un minuto.");
                return;
            }
        }

        cleanExpiredBuckets(loginBuckets);
        cleanExpiredBuckets(downloadBuckets);
        cleanExpiredBuckets(checkNieBuckets);
        cleanExpiredBuckets(boletaDataBuckets);
        cleanExpiredBuckets(reporteConfigBuckets);

        filterChain.doFilter(request, response);
    }

    private boolean tryConsume(String ip, Map<String, RateBucket> buckets, int maxRequests) {
        long now = System.currentTimeMillis();
        RateBucket bucket = buckets.compute(ip, (key, existing) -> {
            if (existing == null || now - existing.windowStart > WINDOW_MS) {
                return new RateBucket(now, 1);
            }
            existing.count++;
            return existing;
        });
        return bucket.count <= maxRequests;
    }

    private void cleanExpiredBuckets(Map<String, RateBucket> buckets) {
        long now = System.currentTimeMillis();
        buckets.entrySet().removeIf(entry -> now - entry.getValue().windowStart > WINDOW_MS * 2);
    }

    private void sendTooManyRequests(HttpServletResponse response, String message) throws IOException {
        response.setStatus(429);
        response.setContentType("application/json");
        response.getWriter().write("{\"message\":\"" + message + "\"}");
    }

    private String getClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isEmpty()) {
            String ip = xForwardedFor.split(",")[0].trim();
            if (ip.matches("^\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$")) {
                return ip;
            }
        }
        return request.getRemoteAddr();
    }

    private static class RateBucket {
        long windowStart;
        int count;

        RateBucket(long windowStart, int count) {
            this.windowStart = windowStart;
            this.count = count;
        }
    }
}
