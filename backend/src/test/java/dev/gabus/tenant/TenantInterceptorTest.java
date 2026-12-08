package dev.gabus.tenant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import org.hibernate.Filter;
import org.hibernate.Session;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import jakarta.persistence.EntityManager;

class TenantInterceptorTest {

    private EntityManager entityManager;
    private Session session;
    private Filter filter;

    @BeforeEach
    void setUp() {
        entityManager = mock(EntityManager.class);
        session = mock(Session.class);
        filter = mock(Filter.class);
        when(entityManager.unwrap(Session.class)).thenReturn(session);
        when(session.enableFilter(TenantInterceptor.FILTRO_ESCUELA)).thenReturn(filter);
        when(session.enableFilter(TenantInterceptor.FILTRO_USUARIO)).thenReturn(filter);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        TenantContext.clear();
    }

    private TenantInterceptor interceptor(boolean habilitado) {
        return new TenantInterceptor(entityManager, habilitado);
    }

    private void autenticar(Role role, Long escuelaId) {
        Usuario usuario = Usuario.builder()
                .id(1L)
                .username("usuario@test.local")
                .role(role)
                .escuelaId(escuelaId)
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(
                        usuario, null, usuario.getAuthorities()));
    }

    @Test
    void conElFlagApagadoNoTocaLaSesion() throws Exception {
        autenticar(Role.ADMIN, 7L);

        boolean continuar = interceptor(false).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        assertThat(continuar).isTrue();
        verifyNoInteractions(entityManager);
        assertThat(TenantContext.isPresent()).isFalse();
    }

    @Test
    void activaElFiltroConLaEscuelaDelUsuario() throws Exception {
        autenticar(Role.ADMIN, 7L);

        interceptor(true).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        verify(session).enableFilter(TenantInterceptor.FILTRO_ESCUELA);
        verify(session).enableFilter(TenantInterceptor.FILTRO_USUARIO);
        verify(filter, org.mockito.Mockito.times(2))
                .setParameter(TenantInterceptor.PARAM_ESCUELA, 7L);
        assertThat(TenantContext.get()).isEqualTo(7L);
    }

    @Test
    void superAdminQuedaExentoDelFiltro() throws Exception {
        autenticar(Role.SUPER_ADMIN, 7L);

        interceptor(true).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_ESCUELA);
        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_USUARIO);
        assertThat(TenantContext.isPresent()).isFalse();
    }

    @Test
    void superAdminPuedeAcotarConLaCabeceraDeEscuela() throws Exception {
        autenticar(Role.SUPER_ADMIN, null);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(TenantInterceptor.HEADER_ESCUELA, "5");

        interceptor(true).preHandle(request, new MockHttpServletResponse(), new Object());

        verify(session).enableFilter(TenantInterceptor.FILTRO_ESCUELA);
        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_USUARIO);
        verify(filter).setParameter(TenantInterceptor.PARAM_ESCUELA, 5L);
        assertThat(TenantContext.get()).isEqualTo(5L);
    }

    @Test
    void superAdminConCabeceraInvalidaNoFiltra() throws Exception {
        autenticar(Role.SUPER_ADMIN, null);
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader(TenantInterceptor.HEADER_ESCUELA, "abc");

        interceptor(true).preHandle(request, new MockHttpServletResponse(), new Object());

        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_ESCUELA);
        assertThat(TenantContext.isPresent()).isFalse();
    }

    @Test
    void sinAutenticacionNoFiltra() throws Exception {
        interceptor(true).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        verifyNoInteractions(entityManager);
    }

    @Test
    void usuarioSinEscuelaNoFiltra() throws Exception {
        autenticar(Role.ADMIN, null);

        interceptor(true).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_ESCUELA);
        verify(session, never()).enableFilter(TenantInterceptor.FILTRO_USUARIO);
    }

    @Test
    void siNoHaySesionDisponibleNoRompeLaPeticion() throws Exception {
        autenticar(Role.ADMIN, 7L);
        when(entityManager.unwrap(Session.class))
                .thenThrow(new IllegalStateException("sin EntityManager enlazado"));

        boolean continuar = interceptor(true).preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());

        assertThat(continuar).isTrue();
        assertThat(TenantContext.isPresent()).isFalse();
    }

    @Test
    void limpiaElContextoAlTerminarLaPeticion() throws Exception {
        autenticar(Role.ADMIN, 7L);
        TenantInterceptor tenantInterceptor = interceptor(true);

        tenantInterceptor.preHandle(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object());
        assertThat(TenantContext.get()).isEqualTo(7L);

        tenantInterceptor.afterCompletion(
                new MockHttpServletRequest(), new MockHttpServletResponse(), new Object(), null);

        assertThat(TenantContext.isPresent()).isFalse();
    }
}
