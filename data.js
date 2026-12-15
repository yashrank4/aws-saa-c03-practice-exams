// Static reference data from the official SAA-C03 exam guide (v1.0).
window.SAA_META = {
  domains: {
    1: { name: 'Design Secure Architectures', short: 'Secure', weight: 0.30 },
    2: { name: 'Design Resilient Architectures', short: 'Resilient', weight: 0.26 },
    3: { name: 'Design High-Performing Architectures', short: 'High-Performing', weight: 0.24 },
    4: { name: 'Design Cost-Optimized Architectures', short: 'Cost-Optimized', weight: 0.20 }
  },
  tasks: {
    '1.1': { name: 'Design secure access to AWS resources', skills: ['Root user and IAM user best practices (MFA)', 'Users, groups, roles and policies', 'Role-based access with STS, role switching and cross-account access', 'Multi-account strategy with Control Tower and SCPs', 'Resource-based policies; federating a directory with IAM roles'] },
    '1.2': { name: 'Design secure workloads and applications', skills: ['VPC security: security groups, route tables, NACLs, NAT gateways', 'Public vs private subnet segmentation', 'Integrating Shield, WAF, IAM Identity Center, Secrets Manager', 'Securing VPN and Direct Connect connections', 'Cognito, GuardDuty and Macie use cases'] },
    '1.3': { name: 'Determine appropriate data security controls', skills: ['Encryption at rest with KMS and key policies', 'Encryption in transit with ACM and TLS', 'Rotating keys and renewing certificates', 'Backups, replication, retention and lifecycle policies', 'Aligning controls to compliance requirements'] },
    '2.1': { name: 'Design scalable and loosely coupled architectures', skills: ['Event-driven, microservice and multi-tier designs', 'Scaling strategies for each component', 'Loose coupling with SQS, SNS, EventBridge, Step Functions', 'Containers (ECS/EKS) vs serverless (Lambda/Fargate)', 'Caching, read replicas and purpose-built services'] },
    '2.2': { name: 'Design highly available and/or fault-tolerant architectures', skills: ['Multi-AZ and multi-Region designs, Route 53 failover', 'Choosing a DR strategy for a given RPO/RTO', 'Removing single points of failure', 'Data durability with backups and replication', 'Service quotas in standby Regions, RDS Proxy, X-Ray'] },
    '3.1': { name: 'Determine high-performing and/or scalable storage', skills: ['S3 vs EFS vs EBS vs FSx by access pattern', 'EBS volume types and performance limits', 'Storage that scales with future needs', 'Hybrid storage options'] },
    '3.2': { name: 'Design high-performing and elastic compute', skills: ['Decoupling so components scale independently', 'Choosing scaling metrics and conditions', 'Instance families and sizes', 'Lambda memory sizing, Fargate, Batch, EMR'] },
    '3.3': { name: 'Determine high-performing database solutions', skills: ['Choosing Aurora vs DynamoDB vs RDS', 'Read replicas and global databases', 'Caching with ElastiCache and DAX', 'Connections, proxies and capacity planning', 'Homogeneous vs heterogeneous migrations'] },
    '3.4': { name: 'Determine high-performing and/or scalable networks', skills: ['CloudFront vs Global Accelerator', 'Subnet tiers, routing and IP addressing', 'Choosing a load balancer', 'VPN, Direct Connect and PrivateLink'] },
    '3.5': { name: 'Determine high-performing data ingestion and transformation', skills: ['Streaming with Kinesis and Data Firehose', 'Data lakes with S3, Lake Formation, Glue, Athena', 'Transfer services: DataSync, Storage Gateway, Snow Family', 'Format conversion (CSV to Parquet) and EMR'] },
    '4.1': { name: 'Design cost-optimized storage', skills: ['S3 storage classes and lifecycle rules', 'EBS volume type selection (gp3, st1, sc1)', 'Lowest-cost data transfer and migration', 'Backup and archival choices, Requester Pays'] },
    '4.2': { name: 'Design cost-optimized compute', skills: ['Spot, Reserved Instances and Savings Plans', 'Rightsizing instance family and size', 'Lambda vs Fargate vs EC2 cost', 'Load balancer choice, scaling and hibernation'] },
    '4.3': { name: 'Design cost-optimized databases', skills: ['DynamoDB vs RDS vs serverless pricing', 'On-demand vs provisioned capacity', 'Backup and retention policies', 'Columnar and purpose-built engines'] },
    '4.4': { name: 'Design cost-optimized networks', skills: ['NAT gateway placement and NAT costs', 'VPC peering vs Transit Gateway', 'Direct Connect vs VPN vs internet', 'VPC endpoints, data transfer routes and CDN'] }
  }
};
