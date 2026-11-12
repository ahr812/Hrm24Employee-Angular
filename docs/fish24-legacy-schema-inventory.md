# Fish24 legacy schema inventory

Source: Fish24Script.sql, read only; SHA256 600A1E39E4219416F53D93A5E389BB7ADF8CD1C4BB838734D10491E97771C8FA. Reviewed 2026-11-13. SQL was not executed. Source script and database login/storage details are not copied into this repository.

39 dbo tables, 39 primary keys, 6 declared foreign keys, one fishir_db.InvoiceSeq sequence. No view, procedure, function, trigger, secondary index or data INSERT definition is present in this export. This describes the supplied file, not independently verified live metadata. Compatibility level 130 does not establish the running SQL Server version.

## Declared relationships

| Source | Target | Delete behavior |
|---|---|---|
| Articles.ArticleCategoryId | ArticleCategories.Id | No cascade declared |
| Comments.ArticleId | Articles.Id | No cascade declared |
| InvoiceDetails.InvoiceId | Invoices.Id | Cascade |
| TicketMessages.TicketId | Tickets.Id | Cascade |
| Transactions.DocumentId | Documents.Id | No cascade declared |
| Transactions.InvoiceId | Invoices.Id | No cascade declared |

## Columns (literal SQL definitions)

### dbo.AccountFinancialManager

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[Fullname] [nvarchar](250) NULL
[Mobile] [nvarchar](11) NULL
[Phone] [nvarchar](11) NULL
[ShebaNumber] [nvarchar](26) NULL
[BankingPortalIsClosed] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.AccountInformation

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[Image] [varbinary](max) NULL
[Type] [int] NULL
[NationalCardImage] [varbinary](max) NULL
[Sex] [int] NULL
[PhoneNumber] [nvarchar](11) NULL
[ProvinceId] [int] NULL
[CountyId] [int] NULL
[CityId] [int] NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.AccountInvoiceIssuance

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[IssueAutomatically] [bit] NOT NULL
[IssueType] [int] NOT NULL
[Address] [nvarchar](1000) NULL
[PostalCode] [nvarchar](15) NULL
[ReceiverFullname] [nvarchar](250) NULL
[ReceiverMobile] [nvarchar](11) NULL
[CreationDate] [datetime] NULL
```

### dbo.AccountLawFirm

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[CompanyName] [nvarchar](250) NULL
[RegistrationNumber] [nvarchar](50) NULL
[NationalNumber] [nvarchar](20) NULL
[EcconomicCode] [nvarchar](50) NULL
[Address] [nvarchar](1000) NULL
[NewspaperImage] [varbinary](max) NULL
[ValueAddedCertificateImage] [varbinary](max) NULL
[Comment] [nvarchar](500) NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.AccountNotification

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[Tickets] [int] NULL
[Documents] [int] NULL
[Transactions] [int] NULL
[Postage] [int] NULL
[Discounts] [int] NULL
[IsFeedMember] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Accounts

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[RoleId] [int] NOT NULL
[Username] [nvarchar](11) NOT NULL
[Code] [int] NULL
[Password] [nvarchar](500) NULL
[Email] [nvarchar](200) NULL
[Fullname] [nvarchar](250) NULL
[NationalCode] [nvarchar](10) NULL
[BirthDate] [nvarchar](10) NULL
[IsActive] [bit] NOT NULL
[ConfirmState] [int] NOT NULL
[Grade] [int] NULL
[CanUseTicketing] [bit] NOT NULL
[HasCredit] [bit] NOT NULL
[CanRefund] [bit] NOT NULL
[Remark] [nvarchar](4000) NULL
[OtpCount] [int] NOT NULL
[LastOtpSendDate] [datetime] NULL
[LastOtpSendDayCount] [int] NOT NULL
[ExpiryDate] [datetime] NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Alerts

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[SenderAccountId] [bigint] NOT NULL
[WorkshopId] [int] NULL
[RecieverId] [bigint] NULL
[Message] [nvarchar](1000) NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.AlertViews

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[AlertId] [int] NOT NULL
[ViewerAccountId] [bigint] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.ArticleCategories

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[CategoryName] [nvarchar](100) NOT NULL
[ShortDescription] [nvarchar](300) NOT NULL
[Picture] [varbinary](max) NOT NULL
[PictureAlt] [nvarchar](100) NOT NULL
[PictureTitle] [nvarchar](100) NOT NULL
[Order] [int] NOT NULL
[Keywords] [nvarchar](160) NOT NULL
[MetaDescription] [nvarchar](280) NOT NULL
[Slug] [nvarchar](200) NOT NULL
[CreationDate] [datetime] NULL
```

### dbo.ArticleLikes

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[ArticleId] [int] NOT NULL
[Ip] [nvarchar](50) NOT NULL
[Browser] [nvarchar](500) NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Articles

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Title] [nvarchar](100) NOT NULL
[ShortDescription] [nchar](300) NOT NULL
[Description] [nvarchar](max) NOT NULL
[Order] [int] NOT NULL
[Picture] [varbinary](max) NOT NULL
[PictureAlt] [nvarchar](100) NOT NULL
[PictureTitle] [nvarchar](100) NOT NULL
[Keywords] [nvarchar](160) NOT NULL
[MetaDescription] [nvarchar](280) NOT NULL
[Slug] [nvarchar](300) NOT NULL
[IsRemoved] [bit] NOT NULL
[ArticleCategoryId] [int] NOT NULL
[CreationDate] [datetime] NULL
```

### dbo.ArticleVisits

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[ArticleId] [int] NOT NULL
[Ip] [nvarchar](50) NOT NULL
[Browser] [nvarchar](500) NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Cities

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[CountyId] [int] NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Comments

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[Mobile] [nvarchar](11) NOT NULL
[Message] [nvarchar](2000) NOT NULL
[Reply] [nvarchar](2000) NULL
[State] [int] NOT NULL
[ArticleId] [int] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.CountDiscountDetails

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[CountDiscountId] [int] NOT NULL
[From] [int] NOT NULL
[To] [int] NOT NULL
[Percentage] [float] NULL
[Amount] [float] NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.CountDiscounts

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](500) NOT NULL
[StartDate] [datetime] NOT NULL
[EndDate] [datetime] NOT NULL
[Grades] [nvarchar](50) NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Counties

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[ProvinceId] [int] NOT NULL
[IsRemoved] [bit] NULL
[CreationDate] [datetime] NULL
```

### dbo.Coupons

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[Code] [int] NOT NULL
[StartDate] [datetime] NOT NULL
[EndDate] [datetime] NOT NULL
[Percentage] [float] NULL
[Amount] [float] NULL
[AllowedCount] [int] NOT NULL
[UsedCount] [int] NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Documents

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[WorkshopId] [int] NOT NULL
[ExpiryDate] [datetime] NOT NULL
[FileName] [nvarchar](500) NOT NULL
[FilePath] [nvarchar](max) NOT NULL
[ContentType] [nvarchar](50) NOT NULL
[PagesCount] [int] NOT NULL
[SendSmsToEmployees] [bit] NOT NULL
[IssueOfficialInvoice] [bit] NOT NULL
[PostInvoice] [bit] NOT NULL
[InvoiceId] [int] NOT NULL
[IsRemoved] [bit] NULL
[IsMainDocumentDeleted] [bit] NOT NULL
[IsDistributedDocumentsDeleted] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.EmployeeAccess

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[EmployerId] [bigint] NOT NULL
[EmployeeMobile] [nvarchar](11) NOT NULL
[CanUseTicketing] [bit] NOT NULL
[IsBlocked] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.EmployeeDocuments

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[EmployeeMobile] [nvarchar](11) NOT NULL
[OwnerAccountId] [bigint] NULL
[DocumentId] [int] NOT NULL
[WorkshopId] [int] NOT NULL
[FilePath] [nvarchar](1000) NOT NULL
[PageNumber] [int] NOT NULL
[CreationDate] [datetime] NOT NULL
[Guid] [uniqueidentifier] NULL
```

### dbo.Feeds

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Mobile] [nvarchar](11) NOT NULL
[Ip] [nvarchar](50) NOT NULL
[Browser] [nvarchar](500) NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.FrequentlyQuestions

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Question] [nvarchar](max) NOT NULL
[Answer] [nvarchar](max) NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.InvoiceDetails

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[InvoiceId] [int] NOT NULL
[PricingId] [int] NOT NULL
[PricingName] [nvarchar](500) NOT NULL
[Count] [int] NOT NULL
[UnitOfMessure] [nvarchar](50) NOT NULL
[UnitPrice] [float] NOT NULL
[TotalPrice] [float] NOT NULL
[TimeDiscountId] [int] NULL
[CountDiscountId] [int] NULL
[CouponId] [int] NULL
[TimeDiscountPrice] [float] NULL
[CountDiscountPrice] [float] NULL
[CouponDiscountPrice] [float] NULL
[TotalDiscount] [float] NULL
[DiscountedPrice] [float] NOT NULL
[TaxPrice] [float] NOT NULL
[FinalPrice] [float] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Invoices

```sql
[Id] [int] NOT NULL
[Number] [int] NOT NULL
[OfficialNumber] [int] NOT NULL
[AccountId] [bigint] NOT NULL
[PayPrice] [float] NOT NULL
[RefId] [bigint] NULL
[IsPaid] [bit] NOT NULL
[WithCredit] [bit] NOT NULL
[PaymentDate] [datetime] NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.IssuedInvoices

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[PayPrice] [bigint] NOT NULL
[Tax] [bigint] NOT NULL
[Discount] [bigint] NOT NULL
[Number] [int] NOT NULL
[Name] [nvarchar](500) NOT NULL
[Message] [nvarchar](500) NOT NULL
[Date] [datetime] NOT NULL
[TransactionId] [bigint] NULL
[CreationDate] [datetime] NOT NULL
[Guid] [uniqueidentifier] NULL
```

### dbo.Messages

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[Family] [nvarchar](50) NOT NULL
[Email] [nvarchar](100) NOT NULL
[Mobile] [nvarchar](20) NOT NULL
[Text] [nvarchar](max) NOT NULL
[IsChecked] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Pricing

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[StartDate] [datetime] NOT NULL
[EndDate] [datetime] NOT NULL
[SmsPrice] [float] NOT NULL
[PostPrice] [float] NOT NULL
[PagePerMonth] [float] NULL
[PagePerThreeMonths] [float] NULL
[PagePerSixMonths] [float] NULL
[PagePerYear] [float] NULL
[FilePerMonth] [float] NULL
[FilePerThreeMonths] [float] NULL
[FilePerSixMonths] [float] NULL
[FilePerYear] [float] NULL
[EmployeePerMonth] [float] NULL
[EmployeePerThreeMonths] [float] NULL
[EmployeePerSixMonths] [float] NULL
[EmployeePerYear] [float] NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Provinces

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.RolePermissions

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[Code] [int] NOT NULL
[RoleId] [int] NOT NULL
```

### dbo.Roles

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](50) NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Setting

```sql
[Id] [tinyint] IDENTITY(1,1) NOT NULL
[Phone] [nvarchar](1000) NOT NULL
[Address] [nvarchar](1000) NOT NULL
[WorkingHours] [nvarchar](1000) NOT NULL
[WhatsAppLink] [nvarchar](1000) NULL
[TelegramLink] [nvarchar](1000) NULL
[InstagramLink] [nvarchar](1000) NULL
[AparatLink] [nvarchar](1000) NULL
[GoogleMapAddress] [nvarchar](max) NULL
[CreationDate] [datetime] NOT NULL
[CompanyName] [nvarchar](500) NULL
[NationalId] [nvarchar](12) NULL
[RegistrationNumber] [nvarchar](12) NULL
[EconomicalNumber] [nvarchar](12) NULL
[Fax] [nvarchar](12) NULL
[PostalCode] [nvarchar](12) NULL
[Email] [nvarchar](50) NULL
[Site] [nvarchar](50) NULL
[EducationVideo] [nvarchar](1000) NULL
[EducationPdf] [varbinary](max) NULL
[EducationText] [nvarchar](max) NULL
[SpecificAccountId1] [int] NULL
[SpecificAccountName1] [nvarchar](500) NULL
[SpecificAccountId2] [int] NULL
[SpecificAccountName2] [nvarchar](500) NULL
[SpecificAccountId3] [int] NULL
[SpecificAccountName3] [nvarchar](500) NULL
[SpecificAccountId4] [int] NULL
[SpecificAccountName4] [nvarchar](500) NULL
[SpecificAccountId5] [int] NULL
[SpecificAccountName5] [nvarchar](500) NULL
[SpecificAccountId6] [int] NULL
[SpecificAccountName6] [nvarchar](500) NULL
[DetailedAccountId1] [int] NULL
[DetailedAccountName1] [nvarchar](500) NULL
[FifthLevelAccountId] [int] NULL
[FifthLevelAccountName] [nvarchar](500) NULL
[AutoInvoice] [bit] NULL
[BankingPortalClosed] [bit] NULL
[SendSmsStatus] [int] NULL
[SendOtpSmsLimitation] [int] NULL
[MinimumWalletTransactionSize] [bigint] NULL
```

### dbo.ShortMessages

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[EmployerId] [bigint] NULL
[EmployeeMobile] [nvarchar](11) NOT NULL
[Message] [nvarchar](max) NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.TicketMessages

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Message] [nvarchar](max) NULL
[Appendix] [varbinary](max) NULL
[AccountId] [bigint] NOT NULL
[TicketId] [int] NOT NULL
[Type] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Tickets

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[DocumentId] [int] NULL
[EmployeeDocumentId] [bigint] NULL
[RoleId] [int] NULL
[EmployerId] [int] NULL
[Status] [int] NOT NULL
[OpenerAccountId] [bigint] NOT NULL
[LastUpdate] [datetime] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.TimeDiscounts

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](500) NOT NULL
[StartDate] [datetime] NOT NULL
[EndDate] [datetime] NOT NULL
[Percentage] [float] NULL
[Amount] [float] NULL
[Grades] [nvarchar](50) NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Transactions

```sql
[Id] [bigint] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[WorkshopId] [int] NULL
[DocumentId] [int] NULL
[InvoiceId] [int] NULL
[IsPaid] [bit] NOT NULL
[Debit] [bigint] NOT NULL
[Credit] [bigint] NOT NULL
[SystemTraceNo] [nvarchar](50) NULL
[RetrivalRefNo] [nvarchar](50) NULL
[Description] [nvarchar](500) NOT NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.ValueAdded

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[Name] [nvarchar](500) NOT NULL
[StartDate] [datetime] NULL
[EndDate] [datetime] NULL
[Tax] [float] NOT NULL
[Complications] [float] NOT NULL
[SumValueAdded] [float] NOT NULL
[IsRemoved] [bit] NOT NULL
[Remark] [nvarchar](1000) NULL
[CreationDate] [datetime] NOT NULL
```

### dbo.Workshops

```sql
[Id] [int] IDENTITY(1,1) NOT NULL
[AccountId] [bigint] NOT NULL
[Name] [nvarchar](500) NOT NULL
[IsRemoved] [bit] NOT NULL
[CreationDate] [datetime] NOT NULL
```
