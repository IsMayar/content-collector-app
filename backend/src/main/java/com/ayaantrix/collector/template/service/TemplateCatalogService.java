package com.ayaantrix.collector.template.service;

import com.ayaantrix.collector.common.error.ApiException;
import com.ayaantrix.collector.template.dto.TemplateCatalogDtos.*;
import com.ayaantrix.collector.template.entity.Template.ProjectType;
import com.ayaantrix.collector.template.repository.TemplateCatalogRepository;
import com.ayaantrix.collector.template.validation.TemplateSchemaValidator;
import com.ayaantrix.collector.workspace.security.WorkspaceAuthorization;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

@Service @Transactional
public class TemplateCatalogService {
    private final WorkspaceAuthorization authorization;
    private final TemplateCatalogRepository repository;
    private final TemplateSchemaValidator validator;
    private final com.ayaantrix.collector.workspace.service.PlanEntitlements plans;
    TemplateCatalogService(WorkspaceAuthorization authorization, TemplateCatalogRepository repository, TemplateSchemaValidator validator, com.ayaantrix.collector.workspace.service.PlanEntitlements plans) {
        this.authorization=authorization; this.repository=repository; this.validator=validator;this.plans=plans;
    }
    public Catalog list(UUID workspace, ProjectType type, String industry) {
        var access=authorization.require(workspace, authorization.actor(), false);
        if (industry != null && (industry.isBlank() || industry.length()>80))
            throw new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","Invalid industry filter.");
        var plan=plans.current(workspace);
        boolean owner=access.member().role()==com.ayaantrix.collector.workspace.entity.WorkspaceRole.OWNER;
        return new Catalog(repository.catalog(workspace,type,industry).stream().filter(v->v.template().builtin() || plan.customTemplates() && (owner || plan.sharedTemplates())).map(v -> {
            var t=v.template(); return new Summary(t.id(),t.title(),t.projectType(),t.industry(),t.builtin(),v.versionNo(),v.id(),iconFor(t.projectType(),t.industry()));
        }).toList());
    }
    static String iconFor(ProjectType type, String industry) {
        return switch (industry == null ? "" : industry.toUpperCase(java.util.Locale.ROOT)) {
            case "PLUMBER" -> "wrench";
            case "ELECTRICIAN" -> "zap";
            case "DENTIST" -> "heart-pulse";
            case "RESTAURANT" -> "utensils";
            case "LAW_FIRM" -> "scale";
            case "REAL_ESTATE" -> "house";
            case "SALON" -> "scissors";
            case "SAAS", "SAAS_STARTUP" -> "rocket";
            case "GENERAL_BUSINESS" -> "briefcase-business";
            case "ECOMMERCE" -> "shopping-cart";
            case "CONSTRUCTION" -> "hard-hat";
            case "HEALTHCARE" -> "stethoscope";
            case "PROFESSIONAL_PORTFOLIO" -> "user-round";
            case "EDUCATION" -> "graduation-cap";
            case "NONPROFIT" -> "hand-heart";
            case "TRUCKING_LOGISTICS" -> "truck";
            case "HOME_IMPROVEMENT" -> "paint-roller";
            case "LANDING_PAGE" -> "megaphone";
            case "HOSPITALITY" -> "bed-double";
            case "FITNESS_WELLNESS" -> "dumbbell";
            case "AUTOMOTIVE" -> "car";
            case "ACCOUNTING" -> "calculator";
            case "CONSULTING" -> "messages-square";
            case "PHOTOGRAPHY" -> "camera";
            case "EVENT_SERVICES" -> "calendar-days";
            case "TRAVEL_AGENCY" -> "plane";
            case "PROPERTY_MANAGEMENT" -> "building-2";
            case "PET_CARE" -> "paw-print";
            case "CRM" -> "contact-round";
            case "MARKETPLACE" -> "store";
            case "BOOKING_PLATFORM" -> "calendar-check";
            case "LEARNING_PLATFORM" -> "book-open";
            case "INVENTORY_MANAGEMENT" -> "boxes";
            case "DELIVERY_APP" -> "package-check";
            case "FITNESS_APP" -> "activity";
            case "COMMUNITY_APP" -> "users-round";
            case "FIELD_SERVICE_APP" -> "clipboard-list";
            case "SPORTS_MEDIA_APP" -> "trophy";
            default -> type == ProjectType.WEB_APP ? "monitor" : type == ProjectType.MOBILE_APP ? "smartphone" : "globe";
        };
    }
    public Definition read(UUID workspace, UUID version) {
        var access=authorization.require(workspace, authorization.actor(), false);
        var record=repository.definition(workspace,version).orElseThrow(() ->
            new ApiException(HttpStatus.NOT_FOUND,"NOT_FOUND","The requested template version is unavailable."));
        if(!record.template().builtin()) {
            var plan=plans.current(workspace);
            plans.require(plan.customTemplates() && (plan.sharedTemplates() || access.member().role()==com.ayaantrix.collector.workspace.entity.WorkspaceRole.OWNER),"custom templates");
        }
        // Parse a fresh independent tree for every consumer. Stored JSON and managed entities remain immutable.
        return new Definition(validator.validate(record.definition()));
    }
}
