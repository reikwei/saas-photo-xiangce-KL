import { AccountSettingsCard } from '../../components/AccountSettings';
import { PageHeader } from '../../components/UI';

export function AdminAccountPage() {
  return (
    <>
      <PageHeader
        title="账号设置"
        description="修改平台管理员的名称、邮箱或密码；修改任何资料都需验证当前密码"
      />
      <div className="max-w-3xl">
        <AccountSettingsCard accent="indigo" />
      </div>
    </>
  );
}
