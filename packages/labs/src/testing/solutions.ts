// A known solution for every lab, one list of commands per step. Only tests import this.
import type { ScenarioStep } from "../scenario";

const EC2_TRUST = { Version: "2012-10-17", Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
const READ_REPORTS = { Version: "2012-10-17", Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } };

export const SOLUTIONS: Record<string, ScenarioStep[][]> = {
  "s3-private-bucket-ec2-access": [
    [{ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST } }],
    [{ service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "read-reports", PolicyDocument: READ_REPORTS } }],
    [
      { service: "iam", action: "CreateInstanceProfile", params: { InstanceProfileName: "web" } },
      { service: "iam", action: "AddRoleToInstanceProfile", params: { InstanceProfileName: "web", RoleName: "app" } },
    ],
    [{ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" } } }, { tick: 3 }],
    [], // a read-only policy on a private bucket already satisfies least-privilege
  ],
};
