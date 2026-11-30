package com.ayaantrix.collector.workspace.service;
import com.ayaantrix.collector.auth.repository.UserAccountRepository;
import com.ayaantrix.collector.auth.service.AccountRequestLimiter;
import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.workspace.dto.WorkspaceDeletionRequest;
import com.ayaantrix.collector.workspace.entity.PlanKey;
import com.ayaantrix.collector.workspace.repository.*;
import com.ayaantrix.collector.workspace.security.WorkspaceAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.util.*;
@Service
@Transactional
public class WorkspaceDeletionRequestService {
    private final WorkspaceAuthorization auth;private final WorkspaceDeletionRequestRepository requests;
    private final WorkspaceRepository workspaces;private final WorkspaceSubscriptionRepository subscriptions;
    private final UserAccountRepository users;private final PasswordEncoder passwords;private final AccountRequestLimiter limits;private final Clock clock;
    public WorkspaceDeletionRequestService(WorkspaceAuthorization auth,WorkspaceDeletionRequestRepository requests,WorkspaceRepository workspaces,
            WorkspaceSubscriptionRepository subscriptions,UserAccountRepository users,PasswordEncoder passwords,AccountRequestLimiter limits,Clock clock) {
        this.auth=auth;this.requests=requests;this.workspaces=workspaces;this.subscriptions=subscriptions;
        this.users=users;this.passwords=passwords;this.limits=limits;this.clock=clock;
    }
    public Map<String,Object> request(UUID workspace,WorkspaceDeletionRequest input) {
        var actor=auth.actor();var access=auth.require(workspace,actor,true);var now=clock.instant();
        limits.check("WORKSPACE_DELETE",actor.toString(),5);
        if(!passwords.matches(input.currentPassword(),users.findById(actor).orElseThrow().getPasswordHash()))
            throw new ApiException(HttpStatus.FORBIDDEN,"REAUTHENTICATION_FAILED","The current password is incorrect.");
        if(!access.workspace().name().equals(input.confirmation()))
            throw new ApiException(HttpStatus.BAD_REQUEST,"CONFIRMATION_REQUIRED","Type the exact workspace name to confirm.");
        var previous=requests.status(workspace);if(previous.isPresent())return previous.get();
        if(subscriptions.lockedForWorkspace(workspace).filter(plan->plan.effectivePlan(now)==PlanKey.FREE).isEmpty() || requests.unsettledBilling(workspace,now))
            throw new ApiException(HttpStatus.CONFLICT,"BILLING_CANCELLATION_REQUIRED","End the paid subscription and resolve pending billing operations before requesting deletion.");
        requests.request(workspace,actor,now);
        access.workspace().requestDeletion(now);workspaces.saveAndFlush(access.workspace());
        return requests.status(workspace).orElseThrow();
    }
    public Map<String,Object> status(UUID workspace){auth.require(workspace,auth.actor(),true);return requests.status(workspace).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","The requested resource is unavailable."));}
}
