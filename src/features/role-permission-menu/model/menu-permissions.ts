// Which permissions each menu's Config Permission page edits: menu_name → { permission key: actions }.
// Generated from legacy general-config/permission/user-role-permission-menu.vue (`mappingPermissionMenu`);
// keep in step with it and with permission.json in jarvis-api.

export type MenuPermissions = Readonly<Record<string, readonly string[]>>;

export const MENU_PERMISSIONS: Readonly<Record<string, MenuPermissions>> = {
  sinclair_dashboard: {
    'sinclair.dashboard': ['read', 'export-data'],
  },
  b2c_dashboard: {
    'b2c-sociolla.data-visibility': [
      'read-qty-gross',
      'read-qty-valid',
      'read-qty-net',
      'read-sales-gross',
      'read-sales-valid',
      'read-sales-net',
      'show-email-customer',
      'is-internal-brand',
    ],
    'b2c-sociolla.dashboard-widget': [
      'read-sales-chart',
      'read-order-chart',
      'read-customer-chart',
      'read-mtd',
      'read-top-10-products',
      'read-top-10-brands',
      'read-top-10-categories',
      'read-top-10-wishlist',
      'read-payment-method-usages',
      'read-product-brand-status',
      'read-top-10-egift-products',
      'read-underperforming-brand',
    ],
    'b2c-sociolla.dashboard-platform': ['read'],
    'b2c-sociolla.sales-operation-dashboard': ['read', 'export-data'],
  },
  b2c_analysis_tool_omnichannel_report: {
    'b2c-sociolla.omnichannel-report': [
      'summary_type',
      'top-products',
      'top-stores',
      'top-categories',
      'daily-order-chart',
    ],
    'b2c-sociolla.all-orders': ['export-data'],
  },
  b2c_analysis_tool_cancel_refund_report: {
    'b2c-sociolla.cancel-refund-report': ['read', 'export-data'],
  },
  all_sociolla_financial_report_net_revenue: {
    'all-sociolla.financial-report-net-revenue': ['read', 'export-data'],
  },
  all_sociolla_financial_report_nmv_sales: {
    'all-sociolla.financial-report-nmv-sales': ['read', 'export-data'],
  },
  all_sociolla_financial_report_offline_store_revenue: {
    'all-sociolla.offline-store-revenue': ['read', 'export-data'],
  },
  all_sociolla_financial_report_store_pnl: {
    'all-sociolla.financial-report-store': ['read', 'export-data'],
  },
  b2c_sales_summary: {
    'b2c-sociolla.sales-summary': ['read', 'export-data'],
  },
  b2c_sales_per_period: {
    'b2c-sociolla.sales-period': ['read', 'export-data'],
  },
  b2c_sales_all_order: {
    'b2c-sociolla.all-orders': ['read', 'export-data'],
  },
  b2c_sales_gift_card: {
    'b2c-sociolla.gift-card': ['read', 'export-data'],
  },
  b2c_sales_mask_subscription: {
    'b2c-sociolla.mask-subcription': ['read', 'export-data'],
  },
  b2c_sales_tags_result: {
    'b2c-sociolla.tags-report': ['read', 'export-data'],
  },
  b2c_sales_campaign_tags_result: {
    'b2c-sociolla.tags-report': ['read', 'export-data'],
  },
  b2c_sales_target_sales: {
    'b2c-sociolla.target-sales': ['read', 'export-data', 'update-config'],
  },
  b2c_sales_monthly_sales_review: {
    'b2c-sociolla.monthly-sales-review': ['read', 'export-data'],
  },
  b2c_sales_operation_dashboard: {
    'b2c-sociolla.sales-operation-dashboard': ['read', 'export-data'],
  },
  b2b_sales_summary: {
    'b2b-sociolla.sales-summary': ['read', 'export-data'],
  },
  b2b_sales_per_period: {
    'b2b-sociolla.sales-period': ['read', 'export-data'],
  },
  b2b_sales_all_order: {
    'b2b-sociolla.all-orders': ['read', 'export-data'],
  },
  b2b_sales_target_sales: {
    'b2b-sociolla.target-sales': ['read', 'export-data', 'update-config'],
  },
  b2c_promotion_management_voucher_usage: {
    'b2c-sociolla.voucher-usage': ['read', 'export-data'],
  },
  b2c_promotion_management_support_promo: {
    'b2c-sociolla.support-promo': ['read', 'export-data'],
  },
  b2c_promotion_management_ongoing_discount: {
    'b2c-sociolla.ongoing-discount': ['read', 'export-data'],
  },
  b2c_promotion_management_gwp_report: {
    'b2c-sociolla.gwp-report': ['read', 'export-data'],
  },
  b2c_promotion_management_flashsale_report: {
    'b2c-sociolla.flashsale-report': ['read', 'export-data'],
  },
  b2c_promotion_management_pwp_report: {
    'b2c-sociolla.pwp-report': ['read', 'export-data'],
  },
  b2c_promotion_management_price_change_summary: {
    'b2c-sociolla.price-change-summary': ['read', 'export-data'],
  },
  b2c_promotion_management_price_elasticity: {
    'b2c-sociolla.price-elasticity': ['read', 'export-data'],
  },
  b2c_promotion_management_master_price_rule: {
    'b2c-sociolla.master-price-rule': ['read', 'export-data', 'read-cost-price-gp'],
  },
  b2c_analysis_tool_cohort: {
    'b2c-sociolla.cohort-analysis': ['read', 'export-data'],
  },
  b2c_analysis_tool_visual_insight: {
    'b2c-sociolla.visual-insight': ['read', 'export-data'],
  },
  b2c_analysis_tool_product_kpi_tracker: {
    'b2c-sociolla.product-kpi-tracker': ['read'],
  },
  b2c_analysis_tool_top_view_products: {
    'b2c-sociolla.top-view-products': ['read', 'export-data'],
  },
  b2c_analysis_tool_category_split: {
    'b2c-sociolla.category-split': ['read', 'export-data'],
  },
  b2c_analysis_tool_monthly_business_review: {
    'b2c-sociolla.monthly-business-review': ['read', 'export-data'],
  },
  soco_analytics_tool_qr_barcode_usage: {
    'soco.qr-barcode-usage': ['read'],
  },
  soco_analytics_tool_member_get_member: {
    'soco.member-get-member': ['read'],
  },
  soco_analytics_tool_soco_point_clique: {
    'soco.soco-point-clique': ['read'],
  },
  soco_analytics_tool_soco_point_summary: {
    'soco.soco-point-summary': ['read'],
  },
  soco_analytics_tool_user_shop_non_shop: {
    'soco.user-shop-non-shop': ['read'],
  },
  inventory_management_current_stock: {
    'inventory-management.all-sociolla.current-stock': ['read', 'read-cogs', 'export-data'],
  },
  inventory_management_alert_oos_offline: {
    'inventory-management.offline-store.alert-oos-offline': ['read', 'export-data'],
  },
  inventory_management_notif_oos: {
    'inventory-management.b2c-sociolla.notif-oos': ['read', 'export-data'],
  },
  inventory_management_delivery_tracking: {
    'inventory-management.b2c-sociolla.delivery-tracking': ['read', 'export-data'],
  },
  inventory_management_slow_moving_sku: {
    'inventory-management.slow-moving-sku': ['read', 'export-data'],
  },
  inventory_management_absolute_variance: {
    'inventory-management.analysis-tools.absolute-variance': [
      'read',
      'export-data',
      'read-overall-performance',
      'read-time-series-visualization',
    ],
  },
  inventory_management_inventory_value: {
    'inventory-management.inventory-value': ['read', 'export-data'],
  },
  sinclair_footfall: {
    'sinclair.footfall': ['read', 'export-data'],
  },
  sinclair_register_conversion_detailed: {
    'sinclair.quick-register-conversion-detail': ['read', 'export-data'],
  },
  sinclair_register_conversion_summarize: {
    'sinclair.quick-register-conversion-summary': ['read', 'export-data'],
  },
  sinclair_satisfaction_rates_detail: {
    'sinclair.nps-detail': ['read', 'export-data'],
  },
  sinclair_contribution_dashboard_category: {
    'sinclair.contribution-dashboard-category': ['read', 'export-data'],
  },
  sinclair_contribution_dashboard_brand: {
    'sinclair.contribution-dashboard-brand': ['read', 'export-data'],
  },
  soco_dashboard: {
    'soco.dashboard-widget': ['read', 'export-data'],
  },
  soco_review: {
    'soco.review': ['read', 'export-data', 'show-email-customer'],
  },
  soco_freebies: {
    'soco.freebies-order': ['read', 'export-data'],
  },
  soco_user_registered: {
    'soco.user-info-registered': ['read', 'export-data', 'show-email-customer'],
  },
  soco_user_beauty_profile: {
    'soco.beauty-profile': ['read', 'export-data', 'show-email-customer'],
  },
  soco_product: {
    'soco.product-hierarchy': ['read', 'export-data'],
  },
  b2b_analysis_tool_sku_sold_assortment: {
    'b2b-sociolla.analysis-tools': ['read-sku-sold-assortment', 'export-sku-sold-assortment'],
  },
  b2b_commerce_report: {
    'b2b-sociolla.sales-commerce-report': ['read', 'export-data'],
  },
  b2b_customer_purchase: {
    'b2b-sociolla.customer-report': ['read', 'export-data'],
  },
  inventory_management_supply_automation_po_suggestion: {
    'supply-automation.master-data': ['read', 'export-data'],
  },
  inventory_management_supply_automation_master_product: {
    'supply-automation.master-data': ['read', 'export-data'],
  },
  inventory_management_supply_automation_master_location: {
    'supply-automation.master-data': ['read', 'export-data'],
  },
  inventory_management_supply_automation_forecast: {
    'supply-automation.master-data': ['read', 'export-data'],
  },
  b2c_daily_tracker_summary: {
    'b2c-sociolla.daily-tracker-summary': ['read', 'export-data'],
  },
  b2c_daily_tracker_daily: {
    'b2c-sociolla.daily-tracker-daily': ['read', 'export-data'],
  },
  b2c_demand_conversion: {
    'b2c-sociolla.demand-conversion': ['read'],
  },
  b2c_product_wishlist: {
    'b2c-sociolla.product-wishlist': ['read', 'export-data'],
  },
  b2c_customer_view: {
    'b2c-sociolla.customer-view': ['read', 'export-data'],
    'b2c-sociolla.data-visibility': ['show-email-customer'],
  },
  b2c_user_tracker: {
    'b2c-sociolla.user-tracker': ['read', 'export-data'],
  },
  all_sociolla_search_report: {
    'all-sociolla.keyword-log-trend': ['read'],
  },
  all_sociolla_sales_target_sales: {
    'all-sociolla.target-sales': ['read'],
  },
  all_sociolla_sales_summary: {
    'all-sociolla.sales-summary': ['read', 'export-data'],
    'all-sociolla.data-visibility': [
      'read-qty-gross',
      'read-qty-valid',
      'read-qty-net',
      'read-sales-gross',
      'read-sales-valid',
      'read-sales-net',
    ],
  },
  all_sociolla_sales_period: {
    'all-sociolla.sales-compare-period': ['read', 'export-data'],
    'all-sociolla.data-visibility': ['read-qty-gross', 'read-qty-valid', 'read-qty-net'],
  },
  all_sociolla_export_report: {
    'all-sociolla.export-report-user-purchase-certain-brand': ['read', 'export-data'],
    'all-sociolla.export-report-product-wishlist-user': ['read', 'export-data'],
    'all-sociolla.export-report-gwp-order': ['read', 'export-data'],
    'all-sociolla.export-report-search-keyword': ['read', 'export-data'],
    'all-sociolla.export-report-socobox': ['read', 'export-data'],
    'all-sociolla.export-report-user-review': ['read', 'export-data'],
    'all-sociolla.export-report-top-sku': ['read', 'export-data'],
    'all-sociolla.export-report-offline-order-price-log': ['read', 'export-data'],
    'all-sociolla.export-report-shopping-cart-cancellation-logs': ['read', 'export-data'],
    'all-sociolla.export-report-cart-product-log-delete': ['export-data'],
  },
  config_group_platform: {
    'general-config.group-platform': ['read', 'write', 'update', 'delete'],
  },
  config_paper_bag_box: {
    'general-config.paper-bags': ['read', 'write', 'delete'],
  },
  config_task_scheduler: {
    'general-config.task': ['read', 'write', 'update', 'execute'],
  },
  config_user_role: {
    'general-config.user-roles': ['read', 'write', 'update', 'read-privilege'],
  },
  config_user_page: {
    'general-config.users': ['read', 'write', 'update', 'read-log-activity'],
  },
  digital_marketing_gs_data_generator: {
    'digital-marketing.data-generator': ['generate', 'export-data'],
  },
  digital_marketing_gs_audience_overview: {
    'digital-marketing.audience-overview': ['read'],
  },
  digital_marketing_gs_ecommerce_overview: {
    'digital-marketing.ecommerce-overview': ['read'],
  },
  digital_marketing_gs_influencer_performance: {
    'digital-marketing.influencer-perf': ['read', 'export-data'],
  },
  sinclair_heatmap: {
    'sinclair.heatmap': ['read'],
  },
  general_config_database_lock_rule: {
    'general-config.database-lock-rules': ['read', 'write', 'update', 'delete', 'export-data'],
  },
  general_config_database_lock_rule_log: {
    'general-config.database-lock-rules-logs': ['read', 'export-data'],
  },
  inventory_management_product_sourcing_rule: {
    'inventory-management.product-sourcing-rules': ['read', 'write', 'update', 'delete', 'export-data', 'import-data'],
  },
  inventory_management_product_sourcing_rule_log: {
    'inventory-management.product-sourcing-rules-logs': ['read', 'export-data'],
  },
  inventory_management_product_sourcing_rule_new: {
    'inventory-management.product-sourcing-rules': ['read', 'write', 'update', 'delete', 'export-data', 'import-data'],
  },
  all_sociolla_financial_report_gp_report: {
    'all-sociolla.gross-profit': ['read', 'export-data'],
  },
  b2b_sales_orders: {
    'b2b-sociolla.sales-orders': ['read', 'export-data'],
  },
  b2b_sales_sales_target: {
    'b2b-sociolla.sales-target': ['read', 'export-data'],
    'b2b-sociolla.sales-target-config': ['export-data', 'import-data'],
  },
  b2c_sales_target_sales_new: {
    'b2c-sociolla.sales-target': ['read', 'export-data'],
    'b2c-sociolla.sales-target-config': ['export-data', 'import-data'],
  },
  config_permission_password_policy_configuration: {
    'general-config.password-policy-configuration': ['read', 'update'],
  },
  sinclair_same_store_sales_growth: {
    'sinclair.sssg-rules': ['read', 'export-data', 'import-data'],
  },
  config_user_logs: {
    'general-config.user-logs': ['read', 'export-data'],
  },
  b2b_sales_operation_dashboard: {
    'b2b-sociolla.sales-operation-dashboard': ['read', 'export-data'],
  },
  config_personalized_filters: {
    'general-config.personalized-filters': ['read', 'write', 'update', 'delete'],
  },
};
