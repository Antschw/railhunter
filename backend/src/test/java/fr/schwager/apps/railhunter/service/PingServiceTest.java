package fr.schwager.apps.railhunter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

import fr.schwager.module.identity.CallerIdentity;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class PingServiceTest {

  @Mock CallerIdentity callerIdentity;

  @InjectMocks PingService pingService;

  @Test
  void ping_returns_the_caller_id_from_the_identity_port() {
    var userId = UUID.randomUUID();
    when(callerIdentity.id()).thenReturn(userId);

    var response = pingService.ping();

    assertThat(response.userId()).isEqualTo(userId);
  }

  @Test
  void ping_reports_dev_version_when_classes_are_not_loaded_from_a_jar() {
    when(callerIdentity.id()).thenReturn(UUID.randomUUID());

    var response = pingService.ping();

    assertThat(response.version()).isEqualTo("dev");
  }
}
