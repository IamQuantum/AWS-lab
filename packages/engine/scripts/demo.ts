// Terminal demo of the flagship permission story, then the EC2 story: npm run demo -w @aws-lab/engine
import { USER_ACTOR, authorize, connections, createState, execute, policyArn, runTerminal, tick, type AuthDecision, type ServiceName, type State } from "../src/index";
import { allow, deny, policy } from "../src/testing/builders";

const OBJECT_ARN = "arn:aws:s3:::reports/q1.txt";
const TRUST = { Version: "2012-10-17", Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
let state: State = createState();

function run(service: ServiceName, actor: string, action: string, params: Record<string, unknown>): void {
  const r = execute(state, { service, action, params, actor });
  let outcome: string;
  if (r.ok) {
    // For reads, also show why access was granted, from the same authorize() the engine used.
    outcome = action === "GetObject" ? `OK (${authorize(state, actor, "s3:GetObject", OBJECT_ARN).message})` : "OK";
  } else {
    const why = (r.error.details as AuthDecision | undefined)?.message;
    outcome = why ? `${r.error.code} (${why})` : `${r.error.code}: ${r.error.message}`;
  }
  console.log(`${actor.padEnd(9)} ${action.padEnd(29)} ${outcome}`);
  state = r.state;
}
const showConnections = () => console.log(`          connections: ${JSON.stringify(connections(state))}`);

run("s3", USER_ACTOR, "CreateBucket", { Bucket: "reports" });
run("s3", USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
run("iam", USER_ACTOR, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();
run("iam", USER_ACTOR, "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*")) });
run("iam", USER_ACTOR, "AttachRolePolicy", { RoleName: "app", PolicyArn: policyArn("ReadReports") });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();
run("s3", USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*", "*")) });
run("s3", "role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" });
run("s3", USER_ACTOR, "GetObject", { Bucket: "reports", Key: "q1.txt" });
showConnections();

console.log("\nFinal decision for role:app reading q1.txt:");
console.log(JSON.stringify(authorize(state, "role:app", "s3:GetObject", OBJECT_ARN), null, 2));

// EC2: an instance acts as its role through an instance profile; security groups decide who can reach it.
console.log("\n--- EC2 ---");
state = createState();
const HTTP = { IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] };
const wait = (seconds: number) => {
  state = tick(state, seconds).state;
  console.log(`          (clock +${seconds}s → ${state.clock}s)`);
};
const term = (instance: string, line: string) => {
  console.log(`${instance}$ ${line}`);
  for (const out of runTerminal(state, instance, line).output) console.log(`  ${out}`);
};
run("s3", USER_ACTOR, "CreateBucket", { Bucket: "reports" });
run("s3", USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
run("iam", USER_ACTOR, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST });
run("iam", USER_ACTOR, "PutRolePolicy", { RoleName: "app", PolicyName: "read", PolicyDocument: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*")) });
run("iam", USER_ACTOR, "CreateInstanceProfile", { InstanceProfileName: "web" });
run("iam", USER_ACTOR, "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" });
run("ec2", USER_ACTOR, "CreateSecurityGroup", { GroupName: "web", Description: "web servers" });
run("ec2", USER_ACTOR, "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [HTTP] });
run("ec2", USER_ACTOR, "RunInstances", { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" }, SecurityGroupIds: ["sg-00000001"] });
run("ec2", USER_ACTOR, "RunInstances", { MinCount: 1, MaxCount: 1 });
term("i-00000001", "aws sts get-caller-identity");
wait(3);
term("i-00000001", "aws sts get-caller-identity");
term("i-00000001", "aws s3 cp s3://reports/q1.txt -");
term("i-00000002", "aws s3 ls");
term("i-00000002", "curl 203.0.113.1");
run("ec2", USER_ACTOR, "RevokeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [HTTP] });
term("i-00000002", "curl 203.0.113.1");
